package db

import (
	"database/sql"
	"fmt"
	"io"
	"strings"
	"time"

	"github.com/72nd/shifts/internal/model"
	"github.com/72nd/shifts/internal/util"
	"github.com/gomarkdown/markdown"
	"github.com/gomarkdown/markdown/ast"
	"github.com/gomarkdown/markdown/html"
	"github.com/gomarkdown/markdown/parser"
)

// ShiftPlan represents a complete shift planning schedule
type ShiftPlan struct {
	ID                int64      `json:"id"`
	Token             string     `json:"token"`
	StartDate         model.Date `json:"start_date"`
	EndDate           model.Date `json:"end_date"`
	CreatedAt         time.Time  `json:"created_at"`
	IsMultilingual    bool       `json:"is_multilingual"`
	TitleDE           *string    `json:"title_de"`
	TitleEN           string     `json:"title_en"`
	DescriptionDE     *string    `json:"description_de"`
	DescriptionEN     string     `json:"description_en"`
	DescriptionDEHTML *string    `json:"description_de_html,omitempty"`
	DescriptionENHTML *string    `json:"description_en_html,omitempty"`
	AdminPassword     string     `json:"-"` // Never sent to client
	DayBoundaryTime   string     `json:"day_boundary_time"`
	CollaborativeMode bool       `json:"collaborative_mode"`
	TimeZone          string     `json:"time_zone"` // IANA name, fixed at creation

	// Coordination settings (see prj/coordination-plan.md)
	ExperienceFieldID *int64 `json:"experience_field_id"` // choice field that defines the experience level
	AttendanceMode    string `json:"attendance_mode"`     // off | participant | admin
	DefaultTargetMin  *int   `json:"default_target_minutes"`
	MinRestMinutes    *int   `json:"min_rest_minutes"`
	MaxDayMinutes     *int   `json:"max_day_minutes"`
	ShowDeclined      bool   `json:"show_declined"` // show declined participations to non-admins
	// CoordinationEnabled switches the coordination tools (person fields, attendance) on for the plan.
	CoordinationEnabled bool `json:"coordination_enabled"`
	// ShowEventDay shows the event day number ("Day 3") next to the dates in the plan views.
	ShowEventDay bool `json:"show_event_day"`

	// ShowHandovers draws short overlaps of two shifts of a type one after the other in timetable and timeline.
	ShowHandovers bool `json:"show_handovers"`

	// Fields are the person fields of the plan (loaded by GetShiftPlanByToken only).
	Fields []PlanField `json:"-"`

	// Links are the event links of the plan in display order (never nil once loaded by token).
	Links []PlanLink `json:"links"`
}

// PlanLink is an event link of a plan, shown with its label only.
type PlanLink struct {
	LabelDE string `json:"label_de"` // "" in single-language plans
	LabelEN string `json:"label_en"`
	URL     string `json:"url"`
}

// getPlanLinks loads the links of a plan in display order; the result is never nil.
func getPlanLinks(q queryer, planID int64) ([]PlanLink, error) {
	rows, err := q.Query(`SELECT label_de, label_en, url FROM plan_links WHERE plan_id = ? ORDER BY sort_order, id`, planID)
	if err != nil {
		return nil, fmt.Errorf("failed to query plan links: %w", err)
	}
	defer rows.Close()
	links := []PlanLink{}
	for rows.Next() {
		var l PlanLink
		if err := rows.Scan(&l.LabelDE, &l.LabelEN, &l.URL); err != nil {
			return nil, fmt.Errorf("failed to scan plan link: %w", err)
		}
		links = append(links, l)
	}
	return links, rows.Err()
}

// replacePlanLinks replaces all links of a plan with the given list (multilingual false clears the German labels).
func replacePlanLinks(tx *sql.Tx, planID int64, links []PlanLink, multilingual bool) error {
	if _, err := tx.Exec(`DELETE FROM plan_links WHERE plan_id = ?`, planID); err != nil {
		return fmt.Errorf("failed to delete plan links: %w", err)
	}
	for i, l := range links {
		if !multilingual {
			l.LabelDE = ""
		}
		if _, err := tx.Exec(`INSERT INTO plan_links (plan_id, sort_order, label_de, label_en, url) VALUES (?, ?, ?, ?, ?)`,
			planID, i, l.LabelDE, l.LabelEN, l.URL); err != nil {
			return fmt.Errorf("failed to insert plan link: %w", err)
		}
	}
	return nil
}

// planColumns are the shift_plans columns in the order scanPlan expects.
const planColumns = `id, token, admin_password, start_date, end_date, created_at,
	is_multilingual, title_de, title_en, description_de, description_en,
	day_boundary_time, collaborative_mode, time_zone,
	experience_field_id, attendance_mode, default_target_minutes, min_rest_minutes, max_day_minutes, show_declined, coordination_enabled, show_event_day, show_handovers`

// scanPlan reads a row selected with planColumns.
func scanPlan(row rowScanner) (ShiftPlan, error) {
	var plan ShiftPlan
	var createdAt string
	var expField, target, rest, maxDay sql.NullInt64
	err := row.Scan(
		&plan.ID,
		&plan.Token,
		&plan.AdminPassword,
		&plan.StartDate,
		&plan.EndDate,
		&createdAt,
		&plan.IsMultilingual,
		&plan.TitleDE,
		&plan.TitleEN,
		&plan.DescriptionDE,
		&plan.DescriptionEN,
		&plan.DayBoundaryTime,
		&plan.CollaborativeMode,
		&plan.TimeZone,
		&expField,
		&plan.AttendanceMode,
		&target,
		&rest,
		&maxDay,
		&plan.ShowDeclined,
		&plan.CoordinationEnabled,
		&plan.ShowEventDay,
		&plan.ShowHandovers,
	)
	if err != nil {
		return plan, err
	}
	if plan.CreatedAt, err = time.Parse(time.RFC3339, createdAt); err != nil {
		return plan, fmt.Errorf("shift_plans id %d: invalid created_at %q: %w", plan.ID, createdAt, err)
	}
	plan.ExperienceFieldID = nullInt64Ptr(expField)
	plan.DefaultTargetMin = nullIntPtr(target)
	plan.MinRestMinutes = nullIntPtr(rest)
	plan.MaxDayMinutes = nullIntPtr(maxDay)
	return plan, nil
}

func nullInt64Ptr(n sql.NullInt64) *int64 {
	if !n.Valid {
		return nil
	}
	v := n.Int64
	return &v
}

func nullIntPtr(n sql.NullInt64) *int {
	if !n.Valid {
		return nil
	}
	v := int(n.Int64)
	return &v
}

// Location returns the plan's time zone, falling back to the default zone if
// the stored name cannot be loaded.
func (p *ShiftPlan) Location() *time.Location {
	if loc, err := time.LoadLocation(p.TimeZone); err == nil && p.TimeZone != "" {
		return loc
	}
	return model.DefaultLocation()
}

// NewShiftPlan contains the data needed to create a new shift plan
type NewShiftPlan struct {
	TitleDE           *string    `json:"title_de"`
	TitleEN           string     `json:"title_en" validate:"required" maxLength:"150"`
	DescriptionDE     *string    `json:"description_de"`
	DescriptionEN     string     `json:"description_en"`
	StartDate         model.Date `json:"start_date"`
	EndDate           model.Date `json:"end_date"`
	IsMultilingual    bool       `json:"is_multilingual"`
	Password          string     `json:"password"`
	DayBoundaryTime   string     `json:"day_boundary_time"`
	CollaborativeMode bool       `json:"collaborative_mode"`
	TimeZone          string     `json:"time_zone"` // only used on create; empty = default zone

	// Coordination settings, only used on update (create leaves the defaults).
	ExperienceFieldID *int64 `json:"-"`
	AttendanceMode    string `json:"-"`
	DefaultTargetMin  *int   `json:"-"`
	MinRestMinutes    *int   `json:"-"`
	MaxDayMinutes     *int   `json:"-"`
	ShowDeclined      bool   `json:"-"`
	// CoordinationEnabled is the coordination switch on update; nil leaves it unchanged.
	CoordinationEnabled *bool `json:"-"`
	// ShowEventDay is the event day switch on update; nil leaves it unchanged.
	ShowEventDay *bool `json:"-"`
	// ShowHandovers is the handover switch on update; nil leaves it unchanged.
	ShowHandovers *bool `json:"-"`
	// KeepCoordination leaves the coordination settings unchanged on update.
	KeepCoordination bool `json:"-"`
	// Links are the event links; nil leaves them unchanged on update, an empty list removes them.
	Links *[]PlanLink `json:"-"`
}

// generateToken generates a random token for shift plans
func generateToken() (string, error) {
	const charset = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"
	const length = 12

	b := make([]byte, length)
	for i := range b {
		n, err := util.RandInt(len(charset))
		if err != nil {
			return "", err
		}
		b[i] = charset[n]
	}
	return string(b), nil
}

// CreateShiftPlan creates a new shift plan and returns it with the generated ID and token
func (db *DB) CreateShiftPlan(plan NewShiftPlan) (*ShiftPlan, error) {
	start := time.Now()
	defer func() {
		db.recordQuery("insert", "shift_plans", start)
	}()

	var result ShiftPlan

	// Validate required fields
	if plan.TitleEN == "" {
		return nil, fmt.Errorf("title_en is required")
	}
	// Beschreibung ist jetzt optional
	// if plan.DescriptionEN == "" {
	// 	return nil, fmt.Errorf("description_en is required")
	// }

	if plan.DayBoundaryTime == "" {
		plan.DayBoundaryTime = "00:00"
	}
	if plan.TimeZone == "" {
		plan.TimeZone = model.DefaultLocation().String()
	}

	// Generate token and password
	token, err := generateToken()
	if err != nil {
		return nil, fmt.Errorf("failed to generate token: %w", err)
	}
	password, err := util.PwdGenerator.Generate()
	if err != nil {
		return nil, fmt.Errorf("failed to generate password: %w", err)
	}
	hashedPassword, err := util.HashPassword(password)
	if err != nil {
		return nil, fmt.Errorf("failed to hash password: %w", err)
	}

	// For single language plans, use English fields only
	if !plan.IsMultilingual {
		plan.TitleDE = nil
		plan.DescriptionDE = nil
	}

	err = db.transaction(func(tx *sql.Tx) error {
		query := `
            INSERT INTO shift_plans (
                token, admin_password, start_date, end_date, created_at,
                is_multilingual, title_de, title_en, description_de, description_en,
                day_boundary_time, collaborative_mode, time_zone
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `
		res, err := tx.Exec(query,
			token,
			hashedPassword,
			plan.StartDate,
			plan.EndDate,
			time.Now().UTC().Format(time.RFC3339),
			plan.IsMultilingual,
			plan.TitleDE,
			plan.TitleEN,
			plan.DescriptionDE,
			plan.DescriptionEN,
			plan.DayBoundaryTime,
			plan.CollaborativeMode,
			plan.TimeZone,
		)
		if err != nil {
			return fmt.Errorf("failed to insert shift plan: %w", err)
		}

		id, err := res.LastInsertId()
		if err != nil {
			return fmt.Errorf("failed to get last insert ID: %w", err)
		}

		if plan.Links != nil {
			if err := replacePlanLinks(tx, id, *plan.Links, plan.IsMultilingual); err != nil {
				return err
			}
		}

		result, err = db.getShiftPlanByID(tx, id)
		if err != nil {
			return fmt.Errorf("failed to load created shift plan: %w", err)
		}

		// Create example data
		if err := db.createExampleShifts(tx, &result); err != nil {
			return fmt.Errorf("failed to create example shifts: %w", err)
		}

		// Set the generated password for the result
		result.AdminPassword = password

		return nil
	})

	if err != nil {
		db.logError("CreateShiftPlan", err, plan)
		db.recordError("insert", err)
		return nil, err
	}

	return &result, nil
}

// createExampleShifts creates example shift types and shifts for a new plan
func (db *DB) createExampleShifts(tx *sql.Tx, plan *ShiftPlan) error {
	// Create example shift type
	shiftType := NewShiftType{
		PlanID:        plan.ID,
		TitleDE:       "Küchendienst",
		TitleEN:       "Kitchen Duty",
		DescriptionDE: "Hilfe in der Küche beim Kochen und Abwaschen",
		DescriptionEN: "Help in the kitchen with cooking and dishes",
		LocationDE:    "Hauptküche",
		LocationEN:    "Main Kitchen",
	}

	// Use the transaction to create the shift type
	query := `
		INSERT INTO shift_types (
			plan_id, sort_order,
			title_de, title_en,
			description_de, description_en,
			location_de, location_en
		) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
	`
	res, err := tx.Exec(query,
		shiftType.PlanID,
		0, // First shift type
		shiftType.TitleDE,
		shiftType.TitleEN,
		shiftType.DescriptionDE,
		shiftType.DescriptionEN,
		shiftType.LocationDE,
		shiftType.LocationEN,
	)
	if err != nil {
		return fmt.Errorf("failed to create shift type: %w", err)
	}

	typeID, err := res.LastInsertId()
	if err != nil {
		return fmt.Errorf("failed to get shift type ID: %w", err)
	}

	// Create shifts for two days
	for day := 0; day < 2; day++ {
		currentDate := plan.StartDate.AddDays(day)

		// Define shifts for the day
		shifts := []NewShift{
			{
				TypeID:    typeID,
				StartTime: currentDate.At(8, 0),
				Duration:  120, // 2 hours
				Required:  2,
				CommentDE: "Frühstücksvorbereitung und Abwasch",
				CommentEN: "Breakfast preparation and cleanup",
			},
			{
				TypeID:    typeID,
				StartTime: currentDate.At(11, 30),
				Duration:  180, // 3 hours
				Required:  3,
				CommentDE: "Mittagessen vorbereiten und aufräumen",
				CommentEN: "Lunch preparation and cleanup",
			},
			{
				TypeID:    typeID,
				StartTime: currentDate.At(17, 0),
				Duration:  180, // 3 hours
				Required:  3,
				CommentDE: "Abendessen vorbereiten und aufräumen",
				CommentEN: "Dinner preparation and cleanup",
			},
			{
				TypeID:    typeID,
				StartTime: currentDate.At(20, 0),
				Duration:  90, // 1.5 hours
				Required:  2,
				CommentDE: "Küche aufräumen und vorbereiten für den nächsten Tag",
				CommentEN: "Kitchen cleanup and preparation for next day",
			},
		}

		// Create each shift
		for _, shift := range shifts {
			query := `
				INSERT INTO shifts (
					type_id, start_time, duration, required,
					comment_de, comment_en
				) VALUES (?, ?, ?, ?, ?, ?)
			`
			if _, err := tx.Exec(query,
				shift.TypeID,
				shift.StartTime,
				shift.Duration,
				shift.Required,
				shift.CommentDE,
				shift.CommentEN,
			); err != nil {
				return fmt.Errorf("failed to create shift: %w", err)
			}
		}
	}

	return nil
}

// renderMarkdown converts markdown text to HTML
func renderMarkdown(text string) string {
	// Create markdown parser with common extensions
	extensions := parser.CommonExtensions | parser.AutoHeadingIDs
	p := parser.NewWithExtensions(extensions)

	// Create HTML renderer with safe options
	opts := html.RendererOptions{
		Flags: html.CommonFlags | html.HrefTargetBlank | html.SkipHTML,
		// Add rel="nofollow" to links
		RenderNodeHook: func(w io.Writer, node ast.Node, entering bool) (ast.WalkStatus, bool) {
			if link, ok := node.(*ast.Link); ok && entering {
				io.WriteString(w, "<a href=\"")
				html.EscapeHTML(w, safeLinkDestination(link.Destination))
				io.WriteString(w, "\" rel=\"nofollow\" target=\"_blank\">")
				return ast.GoToNext, true
			}
			return ast.GoToNext, false
		},
	}
	renderer := html.NewRenderer(opts)

	// Parse and render
	md := p.Parse([]byte(text))
	return string(markdown.Render(md, renderer))
}

// GetShiftPlanByToken retrieves a shift plan by its token, including its person fields
func (db *DB) GetShiftPlanByToken(token string) (*ShiftPlan, error) {
	start := time.Now()
	defer func() {
		db.recordQuery("select", "shift_plans", start)
	}()

	plan, err := scanPlan(db.rdb.QueryRow(`SELECT `+planColumns+` FROM shift_plans WHERE token = ?`, token))
	if err != nil {
		if err == sql.ErrNoRows {
			return nil, nil
		}
		db.logError("GetShiftPlanByToken", err, token)
		db.recordError("select", err)
		return nil, fmt.Errorf("failed to get shift plan: %w", err)
	}

	// Render markdown to HTML
	if plan.DescriptionEN != "" {
		html := renderMarkdown(plan.DescriptionEN)
		plan.DescriptionENHTML = &html
	}
	if plan.DescriptionDE != nil && *plan.DescriptionDE != "" {
		html := renderMarkdown(*plan.DescriptionDE)
		plan.DescriptionDEHTML = &html
	}

	if plan.Fields, err = getPlanFields(db.rdb, plan.ID); err != nil {
		return nil, err
	}
	if plan.Links, err = getPlanLinks(db.rdb, plan.ID); err != nil {
		return nil, err
	}

	return &plan, nil
}

// getShiftPlanByID retrieves a shift plan by ID within a transaction
func (db *DB) getShiftPlanByID(tx *sql.Tx, id int64) (ShiftPlan, error) {
	plan, err := scanPlan(tx.QueryRow(`SELECT `+planColumns+` FROM shift_plans WHERE id = ?`, id))
	if err != nil {
		return plan, fmt.Errorf("failed to scan shift plan: %w", err)
	}
	if plan.Links, err = getPlanLinks(tx, plan.ID); err != nil {
		return plan, err
	}
	return plan, nil
}

// getShiftPlanByToken retrieves a shift plan by token within a transaction
func (db *DB) getShiftPlanByToken(tx *sql.Tx, token string) (ShiftPlan, error) {
	plan, err := scanPlan(tx.QueryRow(`SELECT `+planColumns+` FROM shift_plans WHERE token = ?`, token))
	if err != nil {
		return plan, fmt.Errorf("failed to scan shift plan: %w", err)
	}
	if plan.Links, err = getPlanLinks(tx, plan.ID); err != nil {
		return plan, err
	}
	return plan, nil
}

// ValidateShiftPlanPassword checks if the provided password matches the plan's admin password.
// A legacy SHA-256 hash is replaced by a bcrypt hash after a successful check. After too many
// wrong passwords the client (and, with many clients, the plan as a whole) is blocked for a while and
// ErrTooManyAttempts is returned. client identifies the caller for that count (see ratelimit.go).
func (db *DB) ValidateShiftPlanPassword(planID int64, password, client string) (bool, error) {
	if db.failed.blocked(planID, client) {
		return false, ErrTooManyAttempts
	}
	var storedHash string
	query := `SELECT admin_password FROM shift_plans WHERE id = ?`

	err := db.rdb.QueryRow(query, planID).Scan(&storedHash)
	if err != nil {
		if err == sql.ErrNoRows {
			return false, nil
		}
		db.logError("ValidateShiftPlanPassword", err, planID)
		return false, fmt.Errorf("failed to validate password: %w", err)
	}

	ok, legacy := util.CheckPassword(storedHash, password)
	if !ok {
		db.failed.fail(planID, client)
		db.logger.Warn("wrong admin password", "plan_id", planID)
	}
	if ok && legacy {
		db.upgradePasswordHash(planID, storedHash, password)
	}
	return ok, nil
}

// upgradePasswordHash replaces a legacy hash. Failure is only logged, the next login retries.
func (db *DB) upgradePasswordHash(planID int64, oldHash, password string) {
	newHash, err := util.HashPassword(password)
	if err == nil {
		err = db.transaction(func(tx *sql.Tx) error {
			_, err := tx.Exec(`UPDATE shift_plans SET admin_password = ? WHERE id = ? AND admin_password = ?`,
				newHash, planID, oldHash)
			return err
		})
	}
	if err != nil {
		db.logError("upgradePasswordHash", err, planID)
		return
	}
	db.logger.Info("upgraded admin password hash", "plan_id", planID)
}

// UpdateShiftPlan updates an existing shift plan with new data
func (db *DB) UpdateShiftPlan(token string, plan NewShiftPlan) (*ShiftPlan, error) {
	var result ShiftPlan

	// Validate required fields
	if plan.TitleEN == "" {
		return nil, fmt.Errorf("title_en is required")
	}
	// Beschreibung ist jetzt optional
	// if plan.DescriptionEN == "" {
	// 	return nil, fmt.Errorf("description_en is required")
	// }

	// For single language plans, use English fields only
	if !plan.IsMultilingual {
		plan.TitleDE = nil
		plan.DescriptionDE = nil
	}

	err := db.transaction(func(tx *sql.Tx) error {
		query := `
            UPDATE shift_plans SET
                start_date = ?,
                end_date = ?,
                is_multilingual = ?,
                title_de = ?,
                title_en = ?,
                description_de = ?,
                description_en = ?,
                day_boundary_time = ?,
                collaborative_mode = ?
            WHERE token = ?
        `
		res, err := tx.Exec(query,
			plan.StartDate,
			plan.EndDate,
			plan.IsMultilingual,
			plan.TitleDE,
			plan.TitleEN,
			plan.DescriptionDE,
			plan.DescriptionEN,
			plan.DayBoundaryTime,
			plan.CollaborativeMode,
			token,
		)
		if err != nil {
			return fmt.Errorf("failed to update shift plan: %w", err)
		}

		if !plan.KeepCoordination {
			if _, err := tx.Exec(`
                UPDATE shift_plans SET
                    experience_field_id = ?,
                    attendance_mode = ?,
                    default_target_minutes = ?,
                    min_rest_minutes = ?,
                    max_day_minutes = ?,
                    show_declined = ?
                WHERE token = ?
            `,
				plan.ExperienceFieldID,
				plan.AttendanceMode,
				plan.DefaultTargetMin,
				plan.MinRestMinutes,
				plan.MaxDayMinutes,
				plan.ShowDeclined,
				token,
			); err != nil {
				return fmt.Errorf("failed to update coordination settings: %w", err)
			}
		}

		rowsAffected, err := res.RowsAffected()
		if err != nil {
			return fmt.Errorf("failed to get rows affected: %w", err)
		}
		if rowsAffected == 0 {
			return fmt.Errorf("shift plan not found")
		}

		if plan.CoordinationEnabled != nil {
			if _, err := tx.Exec(`UPDATE shift_plans SET coordination_enabled = ? WHERE token = ?`,
				*plan.CoordinationEnabled, token); err != nil {
				return fmt.Errorf("failed to update coordination switch: %w", err)
			}
		}

		if plan.ShowEventDay != nil {
			if _, err := tx.Exec(`UPDATE shift_plans SET show_event_day = ? WHERE token = ?`,
				*plan.ShowEventDay, token); err != nil {
				return fmt.Errorf("failed to update event day switch: %w", err)
			}
		}

		if plan.ShowHandovers != nil {
			if _, err := tx.Exec(`UPDATE shift_plans SET show_handovers = ? WHERE token = ?`,
				*plan.ShowHandovers, token); err != nil {
				return fmt.Errorf("failed to update handover switch: %w", err)
			}
		}

		if plan.Links != nil {
			var planID int64
			if err := tx.QueryRow(`SELECT id FROM shift_plans WHERE token = ?`, token).Scan(&planID); err != nil {
				return fmt.Errorf("failed to look up shift plan: %w", err)
			}
			if err := replacePlanLinks(tx, planID, *plan.Links, plan.IsMultilingual); err != nil {
				return err
			}
		}

		// Get the updated plan within the transaction to avoid deadlock
		result, err = db.getShiftPlanByToken(tx, token)
		if err != nil {
			return fmt.Errorf("failed to load updated shift plan: %w", err)
		}

		return nil
	})

	if err != nil {
		db.logError("UpdateShiftPlan", err, plan)
		return nil, err
	}

	return &result, nil
}

// DeleteShiftPlan deletes a shift plan and all its related data (shifts, types, participants)
func (db *DB) DeleteShiftPlan(token string, password string) error {
	start := time.Now()
	defer func() {
		db.recordQuery("delete", "shift_plans", start)
	}()

	err := db.transaction(func(tx *sql.Tx) error {
		// First verify the plan exists and password matches
		var planID int64
		var storedHash string
		err := tx.QueryRow("SELECT id, admin_password FROM shift_plans WHERE token = ?", token).Scan(&planID, &storedHash)
		if err != nil {
			if err == sql.ErrNoRows {
				return ErrNotFound
			}
			return fmt.Errorf("failed to get shift plan: %w", err)
		}

		// Verify password. This check is independent of the failed-attempt count on purpose: the route is
		// behind adminMiddleware, which has already counted and limited wrong passwords.
		if ok, _ := util.CheckPassword(storedHash, password); !ok {
			return ErrInvalidPassword
		}

		// Delete all participants first (no foreign key constraints)
		if _, err := tx.Exec(`DELETE FROM participants WHERE shift_id IN (
			SELECT s.id FROM shifts s
			JOIN shift_types st ON s.type_id = st.id
			WHERE st.plan_id = ?
		)`, planID); err != nil {
			return fmt.Errorf("failed to delete participants: %w", err)
		}

		// Delete all shifts
		if _, err := tx.Exec(`DELETE FROM shifts WHERE type_id IN (
			SELECT id FROM shift_types WHERE plan_id = ?
		)`, planID); err != nil {
			return fmt.Errorf("failed to delete shifts: %w", err)
		}

		// Delete all shift types
		if _, err := tx.Exec("DELETE FROM shift_types WHERE plan_id = ?", planID); err != nil {
			return fmt.Errorf("failed to delete shift types: %w", err)
		}

		// Coordination data (also removed by ON DELETE CASCADE; explicit so it does not depend on the pragma)
		for _, table := range []string{"coordination_drafts", "plan_people", "plan_fields", "plan_links", "program_items"} {
			if _, err := tx.Exec("DELETE FROM "+table+" WHERE plan_id = ?", planID); err != nil {
				return fmt.Errorf("failed to delete %s: %w", table, err)
			}
		}

		// Finally delete the plan itself
		if _, err := tx.Exec("DELETE FROM shift_plans WHERE id = ?", planID); err != nil {
			return fmt.Errorf("failed to delete shift plan: %w", err)
		}

		return nil
	})

	if err != nil {
		db.recordError("delete", err)
	}

	return err
}

// safeLinkDestination returns dest if it is a link a browser may follow without running code: http(s),
// mailto, tel, or a relative or fragment link. Anything else, in particular javascript: and data:, becomes "#".
// The Markdown renderer does not filter schemes itself.
func safeLinkDestination(dest []byte) []byte {
	// Browsers ignore tabs and line breaks inside a scheme and leading control characters or blanks
	cleaned := strings.Map(func(r rune) rune {
		if r == '\t' || r == '\n' || r == '\r' {
			return -1
		}
		return r
	}, strings.TrimLeftFunc(string(dest), func(r rune) bool { return r <= ' ' }))
	colon := strings.IndexByte(cleaned, ':')
	if colon < 0 {
		return dest
	}
	// A colon after a slash, question mark or hash is not a scheme separator
	if i := strings.IndexAny(cleaned, "/?#"); i >= 0 && i < colon {
		return dest
	}
	switch strings.ToLower(cleaned[:colon]) {
	case "http", "https", "mailto", "tel":
		return dest
	}
	return []byte("#")
}
