package db

import (
	"database/sql"
	"fmt"
	"strings"
	"time"

	"github.com/72nd/shifts/internal/util"
)

// Activity actions (activity_log.action).
const (
	ActivitySignup       = "signup"       // a person was signed up
	ActivityRemove       = "remove"       // a person was removed
	ActivityAssigned     = "assigned"     // coordination: person assigned
	ActivityDeclined     = "declined"     // coordination: person not selected
	ActivityLock         = "lock"         // shift locked
	ActivityUnlock       = "unlock"       // shift unlocked
	ActivityCoordination = "coordination" // summary of one coordination run (count = number of changes)
	ActivityShiftDeleted = "shift_deleted"
	ActivityShiftTime    = "shift_time" // start or duration of a shift changed
)

// activityKinds maps the filter kinds of the API to the actions they cover.
var activityKinds = map[string][]string{
	"signups":      {ActivitySignup},
	"removals":     {ActivityRemove},
	"decisions":    {ActivityAssigned, ActivityDeclined},
	"locks":        {ActivityLock, ActivityUnlock},
	"coordination": {ActivityCoordination},
	"edits":        {ActivityShiftDeleted, ActivityShiftTime},
}

// ValidActivityKind reports whether kind is a known filter kind ("" means all).
func ValidActivityKind(kind string) bool {
	_, ok := activityKinds[kind]
	return kind == "" || ok
}

// ActivityEntry is one row of the activity log. Actor is the raw user name of the auth proxy,
// empty if the proxy delivered none. The shift is described by a snapshot taken at write time.
type ActivityEntry struct {
	ID           int64
	PlanID       int64
	CreatedAt    time.Time
	Actor        string
	AsAdmin      bool
	Action       string
	ShiftID      *int64
	ShiftTitleDE string
	ShiftTitleEN string
	ShiftStart   string // floating local time, model.DateTimeLayout
	Name         string // the person concerned
	Self         bool   // the actor acted for themselves
	GroupID      string // entries of one coordination run share it
	Count        int    // coordination summary: number of changes
	// Time of the shift before and after an ActivityShiftTime change, empty otherwise.
	OldStart    string
	OldDuration int // minutes
	NewStart    string
	NewDuration int // minutes
	// Children are the single changes of a coordination summary (only filled by ListActivity).
	Children []ActivityEntry
}

// ActivityFilter selects entries of ListActivity. Entries are newest first.
type ActivityFilter struct {
	ShiftID    int64  // 0 = whole plan
	Kind       string // key of activityKinds, "" = all
	Query      string // matches person name and actor, case-insensitive
	OnlyOthers bool   // hide entries where the actor acted for themselves
	Before     int64  // only entries with a smaller ID (paging), 0 = from the newest
	Limit      int
}

// maxActivityChildren caps the single changes returned per coordination summary.
const maxActivityChildren = 200

const activityColumns = `id, plan_id, created_at, actor, as_admin, action, shift_id,
	shift_title_de, shift_title_en, shift_start, name, self, group_id, count,
	old_start, old_duration, new_start, new_duration`

func scanActivity(row rowScanner) (ActivityEntry, error) {
	var e ActivityEntry
	var created string
	var shiftID sql.NullInt64
	if err := row.Scan(&e.ID, &e.PlanID, &created, &e.Actor, &e.AsAdmin, &e.Action, &shiftID,
		&e.ShiftTitleDE, &e.ShiftTitleEN, &e.ShiftStart, &e.Name, &e.Self, &e.GroupID, &e.Count,
		&e.OldStart, &e.OldDuration, &e.NewStart, &e.NewDuration); err != nil {
		return e, err
	}
	if shiftID.Valid {
		e.ShiftID = &shiftID.Int64
	}
	var err error
	e.CreatedAt, err = parseTimestamp("activity_log", e.ID, "created_at", created)
	return e, err
}

// AddActivity writes the entries in one transaction. CreatedAt is set to now.
func (db *DB) AddActivity(planID int64, entries []ActivityEntry) error {
	if len(entries) == 0 {
		return nil
	}
	now := time.Now().UTC().Format(time.RFC3339)
	return db.transaction(func(tx *sql.Tx) error {
		for _, e := range entries {
			var shiftID any
			if e.ShiftID != nil {
				shiftID = *e.ShiftID
			}
			if _, err := tx.Exec(`INSERT INTO activity_log
				(plan_id, created_at, actor, as_admin, action, shift_id, shift_title_de, shift_title_en,
				 shift_start, name, self, group_id, count, old_start, old_duration, new_start, new_duration)
				VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
				planID, now, e.Actor, e.AsAdmin, e.Action, shiftID, e.ShiftTitleDE, e.ShiftTitleEN,
				e.ShiftStart, e.Name, e.Self, e.GroupID, e.Count,
				e.OldStart, e.OldDuration, e.NewStart, e.NewDuration); err != nil {
				return fmt.Errorf("failed to add activity: %w", err)
			}
		}
		return nil
	})
}

// ListActivity returns the entries of a plan, newest first. Without a shift filter the single
// changes of a coordination run are folded into their summary entry (Children). With a shift
// filter the single changes are listed as normal entries and the summaries are left out.
func (db *DB) ListActivity(planID int64, f ActivityFilter) ([]ActivityEntry, error) {
	where := []string{"plan_id = ?"}
	args := []any{planID}
	if f.ShiftID != 0 {
		where = append(where, "shift_id = ?")
		args = append(args, f.ShiftID)
	} else {
		where = append(where, "(group_id = '' OR action = ?)")
		args = append(args, ActivityCoordination)
	}
	if actions := activityKinds[f.Kind]; len(actions) > 0 {
		where = append(where, "action IN (?"+strings.Repeat(",?", len(actions)-1)+")")
		for _, a := range actions {
			args = append(args, a)
		}
	}
	if q := strings.TrimSpace(f.Query); q != "" {
		where = append(where, "(name LIKE ? ESCAPE '\\' OR actor LIKE ? ESCAPE '\\')")
		like := "%" + escapeLike(q) + "%"
		args = append(args, like, like)
	}
	if f.OnlyOthers {
		where = append(where, "self = 0")
	}
	if f.Before > 0 {
		where = append(where, "id < ?")
		args = append(args, f.Before)
	}
	limit := f.Limit
	if limit <= 0 || limit > 200 {
		limit = 50
	}
	args = append(args, limit)

	rows, err := db.rdb.Query(`SELECT `+activityColumns+` FROM activity_log WHERE `+
		strings.Join(where, " AND ")+` ORDER BY id DESC LIMIT ?`, args...)
	if err != nil {
		db.logError("ListActivity", err, planID)
		return nil, fmt.Errorf("failed to list activity: %w", err)
	}
	entries := []ActivityEntry{}
	for rows.Next() {
		e, err := scanActivity(rows)
		if err != nil {
			rows.Close()
			return nil, fmt.Errorf("failed to scan activity: %w", err)
		}
		entries = append(entries, e)
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return nil, err
	}

	if f.ShiftID == 0 {
		for i := range entries {
			if entries[i].Action != ActivityCoordination {
				continue
			}
			children, err := db.activityGroup(planID, entries[i].GroupID)
			if err != nil {
				return nil, err
			}
			entries[i].Children = children
		}
	}
	return entries, nil
}

// activityGroup returns the single changes of one coordination run in the order they were made.
func (db *DB) activityGroup(planID int64, groupID string) ([]ActivityEntry, error) {
	rows, err := db.rdb.Query(`SELECT `+activityColumns+` FROM activity_log
		WHERE plan_id = ? AND group_id = ? AND action <> ? ORDER BY id LIMIT ?`,
		planID, groupID, ActivityCoordination, maxActivityChildren)
	if err != nil {
		return nil, fmt.Errorf("failed to list activity group: %w", err)
	}
	defer rows.Close()
	children := []ActivityEntry{}
	for rows.Next() {
		e, err := scanActivity(rows)
		if err != nil {
			return nil, fmt.Errorf("failed to scan activity: %w", err)
		}
		children = append(children, e)
	}
	return children, rows.Err()
}

// ActivityRecordedSince returns the time of the oldest entry of the plan, nil if there is none.
func (db *DB) ActivityRecordedSince(planID int64) (*time.Time, error) {
	var s sql.NullString
	if err := db.rdb.QueryRow(`SELECT MIN(created_at) FROM activity_log WHERE plan_id = ?`, planID).Scan(&s); err != nil {
		return nil, fmt.Errorf("failed to query activity start: %w", err)
	}
	if !s.Valid {
		return nil, nil
	}
	t, err := parseTimestamp("activity_log", 0, "created_at", s.String)
	if err != nil {
		return nil, err
	}
	return &t, nil
}

// PurgeActivity deletes the entries older than before and returns how many it removed.
func (db *DB) PurgeActivity(before time.Time) (int64, error) {
	res, err := db.Exec(`DELETE FROM activity_log WHERE created_at < ?`, before.UTC().Format(time.RFC3339))
	if err != nil {
		return 0, fmt.Errorf("failed to purge activity: %w", err)
	}
	return res.RowsAffected()
}

// escapeLike escapes the LIKE wildcards of a search text (escape character is a backslash).
func escapeLike(s string) string {
	return strings.NewReplacer(`\`, `\\`, `%`, `\%`, `_`, `\_`).Replace(s)
}

// ExistingShiftIDs returns which of the shift IDs still exist (entries outlive deleted shifts).
func (db *DB) ExistingShiftIDs(ids []int64) (map[int64]bool, error) {
	exist := map[int64]bool{}
	if len(ids) == 0 {
		return exist, nil
	}
	args := make([]any, len(ids))
	for i, id := range ids {
		args[i] = id
	}
	rows, err := db.rdb.Query(`SELECT id FROM shifts WHERE id IN (?`+strings.Repeat(",?", len(ids)-1)+`)`, args...)
	if err != nil {
		return nil, fmt.Errorf("failed to query shifts: %w", err)
	}
	defer rows.Close()
	for rows.Next() {
		var id int64
		if err := rows.Scan(&id); err != nil {
			return nil, fmt.Errorf("failed to scan shift: %w", err)
		}
		exist[id] = true
	}
	return exist, rows.Err()
}

// SignupKey is the key of SignupActors: a shift and a person.
func SignupKey(shiftID int64, name string) string {
	return fmt.Sprintf("%d\x00%s", shiftID, util.PersonKey(name))
}

// SignupActors returns for each person of a shift the proxy user who signed them up most recently, but only
// when that was somebody else; a person who signed up themselves is not in the map.
func (db *DB) SignupActors(planID int64) (map[string]string, error) {
	rows, err := db.rdb.Query(`SELECT shift_id, name, actor, self FROM activity_log
		WHERE plan_id = ? AND action = ? AND shift_id IS NOT NULL ORDER BY id`, planID, ActivitySignup)
	if err != nil {
		return nil, fmt.Errorf("failed to query sign-up actors: %w", err)
	}
	defer rows.Close()
	actors := map[string]string{}
	for rows.Next() {
		var shiftID int64
		var name, actor string
		var self bool
		if err := rows.Scan(&shiftID, &name, &actor, &self); err != nil {
			return nil, fmt.Errorf("failed to scan sign-up actor: %w", err)
		}
		if self {
			actor = ""
		}
		actors[SignupKey(shiftID, name)] = actor
	}
	return actors, rows.Err()
}
