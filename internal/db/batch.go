package db

import (
	"database/sql"
	"errors"
	"fmt"
	"strings"

	"github.com/72nd/shifts/internal/model"
)

// CreateShiftsBatch creates multiple shifts in a single transaction.
// It validates all shifts first, then creates them. If any validation fails,
// the entire operation is aborted. If a DB error occurs during creation,
// the transaction is rolled back.
func (db *DB) CreateShiftsBatch(shifts []NewShift, planID int64) (*model.BatchResult[Shift], error) {
	result := &model.BatchResult[Shift]{
		Success: []Shift{},
		Failed:  []model.BatchItemError{},
	}

	if len(shifts) == 0 {
		return result, nil
	}

	// Get valid type IDs for this plan
	types, err := db.GetShiftTypesByPlan(planID)
	if err != nil {
		return nil, fmt.Errorf("failed to get shift types: %w", err)
	}
	validTypeIDs := make(map[int64]bool)
	for _, t := range types {
		validTypeIDs[t.ID] = true
	}

	// Pre-validate all shifts
	for i, shift := range shifts {
		// Validate required field
		if shift.Required < -1 {
			result.Failed = append(result.Failed, model.BatchItemError{
				Index: i,
				Error: ErrInvalidRequired.Error(),
				Code:  "invalid_required",
			})
			continue
		}

		// Validate type belongs to plan
		if !validTypeIDs[shift.TypeID] {
			result.Failed = append(result.Failed, model.BatchItemError{
				Index: i,
				Error: "shift type not found in this plan",
				Code:  "invalid_type_id",
			})
		}
	}

	// If any validation failed, return early without creating anything
	if len(result.Failed) > 0 {
		return result, nil
	}

	// All validations passed, create shifts in a transaction
	err = db.transaction(func(tx *sql.Tx) error {
		for i, shift := range shifts {
			query := `
				INSERT INTO shifts (
					type_id, start_time, duration, required,
					comment_de, comment_en, link_url, link_label_de, link_label_en,
					load_factor, popularity, exp_needs
				) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
			`
			res, err := tx.Exec(query,
				shift.TypeID,
				shift.StartTime,
				shift.Duration,
				shift.Required,
				shift.CommentDE,
				shift.CommentEN,
				shift.LinkURL,
				shift.LinkLabelDE,
				shift.LinkLabelEN,
				shift.LoadFactor,
				shift.Popularity,
				shift.ExpNeeds,
			)
			if err != nil {
				return fmt.Errorf("failed to insert shift %d: %w", i, err)
			}

			id, err := res.LastInsertId()
			if err != nil {
				return fmt.Errorf("failed to get insert ID %d: %w", i, err)
			}

			// Load the created shift
			created, err := db.getShiftByIDInTx(tx, id)
			if err != nil {
				return fmt.Errorf("failed to load created shift %d: %w", i, err)
			}

			result.Success = append(result.Success, created)
		}

		return nil
	})

	if err != nil {
		db.logError("CreateShiftsBatch", err, len(shifts))
		return nil, err
	}

	return result, nil
}

// ShiftBatchUpdate represents an update operation for a single shift in a batch.
// Fields are optional (use nil to skip updating that field).
type ShiftBatchUpdate struct {
	ID        int64           `json:"id"`
	TypeID    *int64          `json:"type_id,omitempty"`
	StartTime *model.DateTime `json:"start_time,omitempty"`
	Duration  *int            `json:"duration,omitempty"`
	Required  *int            `json:"required,omitempty"`
	CommentDE *string         `json:"comment_de,omitempty"`
	CommentEN *string         `json:"comment_en,omitempty"`

	LinkURL     *string `json:"link_url,omitempty"`
	LinkLabelDE *string `json:"link_label_de,omitempty"`
	LinkLabelEN *string `json:"link_label_en,omitempty"`
}

// errBatchRollback aborts the transaction of a batch whose failures are listed in the result.
var errBatchRollback = errors.New("batch rolled back")

// ErrBatchRejected is returned by UpdateShiftsBatch if its check refused an item.
var ErrBatchRejected = errors.New("batch rejected")

// BatchCheck validates an update against the stored shift inside the transaction. expNeeds are
// the shift's own needs, active counts the participations that occupy a place. false rejects.
type BatchCheck func(index int, expNeeds model.ExpNeeds, active int) bool

// batchShiftInPlan reads what BatchCheck needs; sql.ErrNoRows if the plan has no such shift.
func batchShiftInPlan(tx *sql.Tx, shiftID, planID int64) (expNeeds model.ExpNeeds, active int, err error) {
	err = tx.QueryRow(`
		SELECT s.exp_needs,
			(SELECT COUNT(*) FROM participants WHERE shift_id = s.id AND status <> ?)
		FROM shifts s
		JOIN shift_types t ON s.type_id = t.id
		WHERE s.id = ? AND t.plan_id = ?
	`, StatusDeclined, shiftID, planID).Scan(&expNeeds, &active)
	return expNeeds, active, err
}

// UpdateShiftsBatch updates multiple shifts, all or nothing: if any item fails, nothing is saved
// and Success is empty. check may be nil; if it refuses an item, ErrBatchRejected is returned.
// The second result holds the time changes of
// the updated shifts that touched start or duration and really changed one of them.
func (db *DB) UpdateShiftsBatch(updates []ShiftBatchUpdate, planID int64, check BatchCheck) (*model.BatchResult[int64], []ShiftTimeChange, error) {
	var changes []ShiftTimeChange
	result := &model.BatchResult[int64]{
		Success: []int64{},
		Failed:  []model.BatchItemError{},
	}

	if len(updates) == 0 {
		return result, nil, nil
	}

	// Get valid type IDs for this plan
	types, err := db.GetShiftTypesByPlan(planID)
	if err != nil {
		return nil, nil, fmt.Errorf("failed to get shift types: %w", err)
	}
	validTypeIDs := make(map[int64]bool)
	for _, t := range types {
		validTypeIDs[t.ID] = true
	}

	fail := func(i int, code, msg string) {
		result.Failed = append(result.Failed, model.BatchItemError{Index: i, Error: msg, Code: code})
	}

	err = db.transaction(func(tx *sql.Tx) error {
		rejected := false
		for i, update := range updates {
			if update.Required != nil && *update.Required < -1 {
				fail(i, "invalid_required", ErrInvalidRequired.Error())
				continue
			}
			if update.TypeID != nil && !validTypeIDs[*update.TypeID] {
				fail(i, "invalid_type_id", "shift type not found in this plan")
				continue
			}
			expNeeds, active, err := batchShiftInPlan(tx, update.ID, planID)
			if errors.Is(err, sql.ErrNoRows) {
				fail(i, "not_found", "shift not found in this plan")
				continue
			}
			if err != nil {
				return fmt.Errorf("failed to read shift: %w", err)
			}
			if check != nil && !check(i, expNeeds, active) {
				rejected = true
				continue
			}

			// Build dynamic UPDATE query based on provided fields
			setClauses := []string{}
			args := []interface{}{}

			if update.TypeID != nil {
				setClauses = append(setClauses, "type_id = ?")
				args = append(args, *update.TypeID)
			}
			if update.StartTime != nil {
				setClauses = append(setClauses, "start_time = ?")
				args = append(args, *update.StartTime)
			}
			if update.Duration != nil {
				setClauses = append(setClauses, "duration = ?")
				args = append(args, *update.Duration)
			}
			if update.Required != nil {
				setClauses = append(setClauses, "required = ?")
				args = append(args, *update.Required)
			}
			if update.CommentDE != nil {
				setClauses = append(setClauses, "comment_de = ?")
				args = append(args, *update.CommentDE)
			}
			if update.CommentEN != nil {
				setClauses = append(setClauses, "comment_en = ?")
				args = append(args, *update.CommentEN)
			}
			if update.LinkURL != nil {
				setClauses = append(setClauses, "link_url = ?")
				args = append(args, *update.LinkURL)
			}
			if update.LinkLabelDE != nil {
				setClauses = append(setClauses, "link_label_de = ?")
				args = append(args, *update.LinkLabelDE)
			}
			if update.LinkLabelEN != nil {
				setClauses = append(setClauses, "link_label_en = ?")
				args = append(args, *update.LinkLabelEN)
			}

			// Skip if no fields to update
			if len(setClauses) == 0 {
				fail(i, "invalid_input", "no fields to update")
				continue
			}

			// Construct query with dynamic SET clause
			query := "UPDATE shifts SET " + strings.Join(setClauses, ", ") + " WHERE id = ?"

			// Add ID to args
			args = append(args, update.ID)

			// Read the old time before writing (only if the update touches it)
			var change *ShiftTimeChange
			if update.StartTime != nil || update.Duration != nil {
				c, err := shiftTimeInTx(tx, update.ID)
				if err != nil {
					return fmt.Errorf("failed to read shift: %w", err)
				}
				if update.StartTime != nil {
					c.NewStart = *update.StartTime
				}
				if update.Duration != nil {
					c.NewDuration = *update.Duration
				}
				change = &c
			}

			if _, err := tx.Exec(query, args...); err != nil {
				return fmt.Errorf("failed to update shift %d: %w", update.ID, err)
			}

			result.Success = append(result.Success, update.ID)
			if change != nil && change.Changed() {
				changes = append(changes, *change)
			}
		}
		if rejected {
			return ErrBatchRejected
		}
		if len(result.Failed) > 0 {
			return errBatchRollback
		}
		return nil
	})

	if errors.Is(err, errBatchRollback) {
		result.Success = []int64{}
		return result, nil, nil
	}
	if errors.Is(err, ErrBatchRejected) {
		return nil, nil, err
	}
	if err != nil {
		db.logError("UpdateShiftsBatch", err, len(updates))
		return nil, nil, err
	}

	return result, changes, nil
}

// DeleteShiftsBatch deletes multiple shifts, all or nothing: if any item fails, nothing is
// deleted and Success is empty.
func (db *DB) DeleteShiftsBatch(shiftIDs []int64, planID int64) (*model.BatchResult[int64], error) {
	result := &model.BatchResult[int64]{
		Success: []int64{},
		Failed:  []model.BatchItemError{},
	}

	if len(shiftIDs) == 0 {
		return result, nil
	}

	err := db.transaction(func(tx *sql.Tx) error {
		for i, shiftID := range shiftIDs {
			// Participants are deleted automatically via CASCADE
			res, err := tx.Exec(
				"DELETE FROM shifts WHERE id = ? AND type_id IN (SELECT id FROM shift_types WHERE plan_id = ?)",
				shiftID, planID)
			if err != nil {
				return fmt.Errorf("failed to delete shift %d: %w", shiftID, err)
			}
			rows, err := res.RowsAffected()
			if err != nil {
				return fmt.Errorf("failed to get rows affected: %w", err)
			}
			if rows == 0 {
				result.Failed = append(result.Failed, model.BatchItemError{
					Index: i,
					Error: "shift not found in this plan",
					Code:  "not_found",
				})
				continue
			}
			result.Success = append(result.Success, shiftID)
		}
		if len(result.Failed) > 0 {
			return errBatchRollback
		}
		return nil
	})

	if errors.Is(err, errBatchRollback) {
		result.Success = []int64{}
		return result, nil
	}
	if err != nil {
		db.logError("DeleteShiftsBatch", err, len(shiftIDs))
		return nil, err
	}

	return result, nil
}

// getShiftByIDInTx retrieves a shift by ID within a transaction (without loading participants)
func (db *DB) getShiftByIDInTx(tx *sql.Tx, id int64) (Shift, error) {
	var s Shift

	query := `
		SELECT id, type_id, start_time, duration, required,
			   comment_de, comment_en, link_url, link_label_de, link_label_en, is_locked,
			   load_factor, popularity, exp_needs
		FROM shifts
		WHERE id = ?
	`
	err := tx.QueryRow(query, id).Scan(
		&s.ID,
		&s.TypeID,
		&s.StartTime,
		&s.Duration,
		&s.Required,
		&s.CommentDE,
		&s.CommentEN,
		&s.LinkURL,
		&s.LinkLabelDE,
		&s.LinkLabelEN,
		&s.IsLocked,
		&s.LoadFactor,
		&s.Popularity,
		&s.ExpNeeds,
	)
	if err != nil {
		return s, fmt.Errorf("failed to scan shift: %w", err)
	}

	return s, nil
}

// BatchSignup is one sign-up of AddParticipantsBatch.
type BatchSignup struct {
	ShiftID int64
	Name    string
}

// BatchSignupAdded is a successful sign-up of AddParticipantsBatch.
type BatchSignupAdded struct {
	Index       int
	ShiftID     int64
	Participant *Participant
}

// AddParticipantsBatch signs people up for shifts of the plan, like AddParticipant with
// allowLocked (the caller is an admin). Items are independent: each runs in its own
// transaction and one that cannot be added (unknown shift, full, duplicate, declined) is
// reported in Failed while the others succeed.
func (db *DB) AddParticipantsBatch(items []BatchSignup, planID int64) (*model.BatchResult[BatchSignupAdded], error) {
	result := &model.BatchResult[BatchSignupAdded]{
		Success: []BatchSignupAdded{},
		Failed:  []model.BatchItemError{},
	}
	owned := map[int64]bool{}
	for i, item := range items {
		ok, seen := owned[item.ShiftID]
		if !seen {
			var err error
			if ok, err = db.VerifyShiftBelongsToPlan(item.ShiftID, planID); err != nil {
				return nil, err
			}
			owned[item.ShiftID] = ok
		}
		if !ok {
			result.Failed = append(result.Failed, model.BatchItemError{Index: i, Error: "shift not found in this plan", Code: "not_found"})
			continue
		}

		p, err := db.AddParticipant(item.ShiftID, item.Name, nil, true)
		switch {
		case err == nil:
			result.Success = append(result.Success, BatchSignupAdded{Index: i, ShiftID: item.ShiftID, Participant: p})
		case errors.Is(err, ErrShiftFull):
			result.Failed = append(result.Failed, model.BatchItemError{Index: i, Error: err.Error(), Code: "shift_full"})
		case errors.Is(err, ErrParticipantExists):
			result.Failed = append(result.Failed, model.BatchItemError{Index: i, Error: err.Error(), Code: "duplicate_name"})
		case errors.Is(err, ErrParticipantDeclined):
			result.Failed = append(result.Failed, model.BatchItemError{Index: i, Error: err.Error(), Code: "participant_declined"})
		default:
			db.logError("AddParticipantsBatch", err, item.ShiftID)
			result.Failed = append(result.Failed, model.BatchItemError{Index: i, Error: "failed to add participant", Code: "db_error"})
		}
	}
	return result, nil
}
