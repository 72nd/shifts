package web

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"net/http"
	"strconv"
	"time"

	"github.com/72nd/shifts/internal/db"
	"github.com/72nd/shifts/internal/model"
	"github.com/72nd/shifts/internal/util"
)

// The activity log records who (proxy user) signed up, removed, assigned or locked what.
// It exists only behind an auth proxy (AuthProxyConfig.Enabled) and is readable by admins only.
// Writing is best effort: a failing log entry never fails the change it describes.

const activityPageSize = 50

// activityShift is the snapshot of a shift stored with an entry (the shift may be deleted later).
type activityShift struct {
	id      int64
	titleDE string
	titleEN string
	start   string
}

// shiftSnapshot describes a shift for the log. A shift or type that cannot be read gives an empty description.
func (s *Server) shiftSnapshot(planID, shiftID int64) activityShift {
	snap := activityShift{id: shiftID}
	shift, err := s.db.GetShiftByID(shiftID)
	if err != nil || shift == nil {
		return snap
	}
	snap.start = shift.StartTime.String()
	if st, err := s.db.GetShiftTypeByID(planID, shift.TypeID); err == nil && st != nil {
		snap.titleDE, snap.titleEN = st.TitleDE, st.TitleEN
	}
	return snap
}

// activityEntry builds an entry for the request's user. asAdmin: the request used the admin password.
func (s *Server) activityEntry(r *http.Request, action string, shift *activityShift, name string, asAdmin bool) db.ActivityEntry {
	actor := s.auth.rawUser(r)
	e := db.ActivityEntry{
		Actor:   actor,
		AsAdmin: asAdmin,
		Action:  action,
		Name:    name,
		Self:    name != "" && actor != "" && util.PersonKey(name) == util.PersonKey(nicknameFromUser(actor)),
	}
	if shift != nil {
		id := shift.id
		e.ShiftID = &id
		e.ShiftTitleDE, e.ShiftTitleEN, e.ShiftStart = shift.titleDE, shift.titleEN, shift.start
	}
	return e
}

// recordActivity writes the entries if the auth proxy is on. Errors are logged only.
func (s *Server) recordActivity(planID int64, entries ...db.ActivityEntry) {
	if !s.auth.Enabled {
		return
	}
	if err := s.db.AddActivity(planID, entries); err != nil {
		s.logger.Error("failed to record activity", "plan_id", planID, "error", err)
	}
}

// recordShiftTimes logs one entry per shift whose start or duration changed (admin requests).
func (s *Server) recordShiftTimes(r *http.Request, planID int64, changes ...db.ShiftTimeChange) {
	if !s.auth.Enabled {
		return
	}
	entries := make([]db.ActivityEntry, 0, len(changes))
	for _, c := range changes {
		if !c.Changed() {
			continue
		}
		snap := s.shiftSnapshot(planID, c.ShiftID)
		snap.start = c.NewStart.String()
		e := s.activityEntry(r, db.ActivityShiftTime, &snap, "", true)
		e.OldStart, e.OldDuration = c.OldStart.String(), c.OldDuration
		e.NewStart, e.NewDuration = c.NewStart.String(), c.NewDuration
		entries = append(entries, e)
	}
	s.recordActivity(planID, entries...)
}

// newGroupID returns a random ID that ties the entries of one coordination run together.
func newGroupID() string {
	b := make([]byte, 8)
	_, _ = rand.Read(b)
	return hex.EncodeToString(b)
}

// recordCoordination logs the operations and locks of one coordination run plus one summary entry.
func (s *Server) recordCoordination(r *http.Request, planID int64, ops []db.CoordinationOp, lock []int64) {
	if !s.auth.Enabled {
		return
	}
	group := newGroupID()
	shifts := map[int64]*activityShift{}
	snap := func(id int64) *activityShift {
		if sh, ok := shifts[id]; ok {
			return sh
		}
		sh := s.shiftSnapshot(planID, id)
		shifts[id] = &sh
		return &sh
	}
	actions := map[string]string{
		db.StatusAssigned: db.ActivityAssigned,
		db.StatusDeclined: db.ActivityDeclined,
		db.StatusSignedUp: db.ActivitySignup,
		db.StatusRemove:   db.ActivityRemove,
	}
	entries := make([]db.ActivityEntry, 0, len(ops)+len(lock)+1)
	for _, op := range ops {
		e := s.activityEntry(r, actions[op.Status], snap(op.ShiftID), op.Name, true)
		e.GroupID = group
		entries = append(entries, e)
	}
	for _, id := range lock {
		e := s.activityEntry(r, db.ActivityLock, snap(id), "", true)
		e.GroupID = group
		entries = append(entries, e)
	}
	summary := s.activityEntry(r, db.ActivityCoordination, nil, "", true)
	summary.GroupID = group
	summary.Count = len(ops) + len(lock)
	entries = append(entries, summary)
	s.recordActivity(planID, entries...)
}

// handleActivityPage renders the activity log page (admin only; the page checks the login in the browser).
func (s *Server) handleActivityPage(w http.ResponseWriter, r *http.Request) {
	if !s.auth.Enabled {
		http.NotFound(w, r)
		return
	}
	plan, ok := s.getPlanByToken(w, r)
	if !ok {
		return
	}
	s.templates.render(w, r, "activity.html", map[string]interface{}{"plan": plan})
}

// handleGetActivity returns a page of the activity log (admin only, 404 without auth proxy).
func (s *Server) handleGetActivity(w http.ResponseWriter, r *http.Request) {
	if !s.auth.Enabled {
		s.RespondWithError(w, NewAppError(ErrResourceNotFound, "Not found", http.StatusNotFound, nil))
		return
	}
	plan, ok := s.getPlanByToken(w, r)
	if !ok {
		return
	}
	q := r.URL.Query()
	f := db.ActivityFilter{
		Kind:       q.Get("kind"),
		Query:      q.Get("q"),
		OnlyOthers: q.Get("others") == "1",
		Limit:      activityPageSize,
	}
	if !db.ValidActivityKind(f.Kind) {
		s.RespondWithError(w, NewAppError(ErrInvalidInput, "Invalid kind", http.StatusBadRequest, nil))
		return
	}
	limit := int64(f.Limit)
	for param, dst := range map[string]*int64{"shift": &f.ShiftID, "before": &f.Before, "limit": &limit} {
		if v := q.Get(param); v != "" {
			n, err := strconv.ParseInt(v, 10, 64)
			if err != nil || n < 0 {
				s.RespondWithError(w, NewAppError(ErrInvalidInput, "Invalid "+param, http.StatusBadRequest, err))
				return
			}
			*dst = n
		}
	}

	if limit > 0 && limit <= 200 {
		f.Limit = int(limit)
	}

	entries, err := s.db.ListActivity(plan.ID, f)
	if err != nil {
		s.RespondWithError(w, NewAppError(ErrDatabaseError, "Failed to load activity", http.StatusInternalServerError, err))
		return
	}
	since, err := s.db.ActivityRecordedSince(plan.ID)
	if err != nil {
		s.RespondWithError(w, NewAppError(ErrDatabaseError, "Failed to load activity", http.StatusInternalServerError, err))
		return
	}

	// Which shifts of the entries still exist?
	var ids []int64
	for _, e := range entries {
		if e.ShiftID != nil {
			ids = append(ids, *e.ShiftID)
		}
		for _, c := range e.Children {
			if c.ShiftID != nil {
				ids = append(ids, *c.ShiftID)
			}
		}
	}
	exist, err := s.db.ExistingShiftIDs(ids)
	if err != nil {
		s.RespondWithError(w, NewAppError(ErrDatabaseError, "Failed to load activity", http.StatusInternalServerError, err))
		return
	}

	resp := model.ActivityResponse{Entries: make([]model.ActivityEntry, len(entries)), RecordedSince: since}
	for i, e := range entries {
		resp.Entries[i] = toActivityEntry(e, exist)
	}
	if len(entries) == f.Limit {
		next := entries[len(entries)-1].ID
		resp.NextBefore = &next
	}
	s.respondJSON(w, resp)
}

func toActivityEntry(e db.ActivityEntry, exist map[int64]bool) model.ActivityEntry {
	out := model.ActivityEntry{
		ID: e.ID, At: e.CreatedAt, Actor: e.Actor, ActorShort: nicknameFromUser(e.Actor), AsAdmin: e.AsAdmin,
		Action: e.Action, ShiftID: e.ShiftID, ShiftTitleDE: e.ShiftTitleDE, ShiftTitleEN: e.ShiftTitleEN,
		ShiftStart: e.ShiftStart, ShiftDeleted: e.ShiftID != nil && !exist[*e.ShiftID],
		Name: e.Name, Self: e.Self, Count: e.Count,
		OldStart: e.OldStart, OldDuration: e.OldDuration, NewStart: e.NewStart, NewDuration: e.NewDuration,
	}
	for _, c := range e.Children {
		out.Children = append(out.Children, toActivityEntry(c, exist))
	}
	return out
}

// runActivityPurge deletes expired entries at the start and then once an hour until ctx ends.
func (s *Server) runActivityPurge(ctx context.Context) {
	if !s.auth.Enabled || s.auth.ActivityDays <= 0 {
		return
	}
	purge := func() {
		cutoff := time.Now().AddDate(0, 0, -s.auth.ActivityDays)
		n, err := s.db.PurgeActivity(cutoff)
		if err != nil {
			s.logger.Error("failed to purge activity log", "error", err)
		} else if n > 0 {
			s.logger.Info("purged activity log", "entries", n)
		}
	}
	purge()
	ticker := time.NewTicker(time.Hour)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			purge()
		}
	}
}

// addAttribution fills ParticipantResponse.AddedBy for admins behind an auth proxy: who signed a person up
// for someone else. Everybody else gets the response unchanged.
func (s *Server) addAttribution(r *http.Request, plan *db.ShiftPlan, types []model.ShiftTypeResponse) {
	if !s.auth.Enabled || !s.isAdminRequest(r, plan) {
		return
	}
	actors, err := s.db.SignupActors(plan.ID)
	if err != nil {
		s.logger.Error("failed to load sign-up actors", "plan_id", plan.ID, "error", err)
		return
	}
	for i := range types {
		for j := range types[i].Shifts {
			ps := types[i].Shifts[j].Participants
			for k := range ps {
				if actor := actors[db.SignupKey(types[i].Shifts[j].ID, ps[k].Name)]; actor != "" {
					ps[k].AddedBy = nicknameFromUser(actor)
				}
			}
		}
	}
}
