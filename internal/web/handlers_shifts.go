package web

import (
	"net/http"
	"strconv"
	"strings"

	"github.com/72nd/shifts/internal/db"
	"github.com/72nd/shifts/internal/model"
	"github.com/72nd/shifts/internal/validation"
)

// parseJSONTimes is like parseJSON but returns the reason to the client if a
// date or time field is malformed (e.g. carries an offset or "Z"), so the user
// gets a readable 400 instead of a generic "Invalid request body".
func (s *Server) parseJSONTimes(w http.ResponseWriter, r *http.Request, target interface{}) bool {
	if err := decodeJSONBody(r.Body, target); err != nil {
		msg := "Invalid request body"
		if strings.Contains(err.Error(), "invalid date") {
			msg = "Invalid request body: " + err.Error() + " (times are local to the plan and must not carry an offset or Z; reload the page if it is outdated)"
		}
		s.RespondWithError(w, NewAppError(ErrInvalidInput, msg, http.StatusBadRequest, err))
		return false
	}
	return true
}

// handleCreateShift creates a new shift
func (s *Server) handleCreateShift(w http.ResponseWriter, r *http.Request) {
	var shift db.NewShift
	if !s.parseJSONTimes(w, r, &shift) {
		return
	}
	shift.ExpMinLevel = emptyToNil(shift.ExpMinLevel)

	// Get plan first (needed for validation)
	plan, ok := s.getPlanByToken(w, r)
	if !ok {
		return
	}

	// Validate and sanitize input (including plan date range check)
	if result := validation.ValidateNewShiftWithPlanDates(&shift, plan.StartDate, plan.EndDate, plan.DayBoundaryTime); result.HasErrors() {
		s.respondValidationError(w, result)
		return
	}

	if result := validateShiftOverrides(&shift, plan); result.HasErrors() {
		s.respondValidationError(w, result)
		return
	}

	// Get the shift type to verify it belongs to this plan
	types, err := s.db.GetShiftTypesByPlan(plan.ID)
	if err != nil {
		s.RespondWithError(w, NewAppError(
			ErrDatabaseError,
			"Failed to verify shift type",
			http.StatusInternalServerError,
			err,
		))
		return
	}

	// Check if the type exists in this plan
	typeExists := false
	for _, t := range types {
		if t.ID == shift.TypeID {
			typeExists = true
			break
		}
	}

	if !typeExists {
		s.RespondWithError(w, NewAppError(
			ErrResourceNotFound,
			"Shift type not found",
			http.StatusNotFound,
			nil,
		))
		return
	}

	// Create the shift
	createdShift, err := s.db.CreateShift(shift)
	if err != nil {
		s.RespondWithError(w, NewAppError(
			ErrDatabaseError,
			"Failed to create shift",
			http.StatusInternalServerError,
			err,
		))
		return
	}

	// Track metrics
	shiftsCreatedTotal.WithLabelValues(planLabel(plan)).Inc()
	s.notifyPlanChanged(plan.ID, scopeShifts)

	// Convert to response DTO
	response := ShiftToResponse(createdShift)
	s.respondJSON(w, response)
}

// handleUpdateShift updates an existing shift
func (s *Server) handleUpdateShift(w http.ResponseWriter, r *http.Request) {
	// Get plan and shift ID
	plan, ok := s.getPlanByToken(w, r)
	if !ok {
		return
	}

	shiftID, ok := s.getShiftID(w, r)
	if !ok {
		return
	}

	// Verify shift belongs to plan
	if !s.verifyShiftOwnership(w, shiftID, plan.ID) {
		return
	}

	// Parse and validate input
	var req model.ShiftUpdateRequest
	if !s.parseJSONTimes(w, r, &req) {
		return
	}

	// Validate including plan date range check
	if result := validation.ValidateShiftUpdateWithPlanDates(&req, plan.StartDate, plan.EndDate, plan.DayBoundaryTime); result.HasErrors() {
		s.respondValidationError(w, result)
		return
	}

	if result := validateShiftOverrides(&db.NewShift{
		Required:    req.Required,
		LoadFactor:  req.LoadFactor,
		Popularity:  req.Popularity,
		ExpMinCount: req.ExpMinCount,
		ExpMinLevel: req.ExpMinLevel,
	}, plan); result.HasErrors() {
		s.respondValidationError(w, result)
		return
	}

	// Convert to db.Shift for the update. The overrides are replaced as a whole:
	// null or omitted means "as the shift type".
	shift := db.Shift{
		TypeID:      req.TypeID,
		StartTime:   req.StartTime,
		Duration:    req.Duration,
		Required:    req.Required,
		CommentDE:   req.CommentDE,
		CommentEN:   req.CommentEN,
		LinkURL:     req.LinkURL,
		LinkLabelDE: req.LinkLabelDE,
		LinkLabelEN: req.LinkLabelEN,
		LoadFactor:  req.LoadFactor,
		Popularity:  req.Popularity,
		ExpMinCount: req.ExpMinCount,
		ExpMinLevel: emptyToNil(req.ExpMinLevel),
	}

	// Update the shift
	change, err := s.db.UpdateShift(shiftID, shift)
	if err != nil {
		s.RespondWithError(w, NewAppError(
			ErrDatabaseError,
			"Failed to update shift",
			http.StatusInternalServerError,
			err,
		))
		return
	}

	s.recordShiftTimes(r, plan.ID, change)
	s.notifyPlanChanged(plan.ID, scopeShifts)
	s.respondNoContent(w)
}

// handleDeleteShift deletes an existing shift
func (s *Server) handleDeleteShift(w http.ResponseWriter, r *http.Request) {
	// Get plan and shift ID
	plan, ok := s.getPlanByToken(w, r)
	if !ok {
		return
	}

	shiftID, ok := s.getShiftID(w, r)
	if !ok {
		return
	}

	// Verify shift belongs to plan
	if !s.verifyShiftOwnership(w, shiftID, plan.ID) {
		return
	}

	// Describe the shift for the activity log while it still exists
	var snap activityShift
	if s.auth.Enabled {
		snap = s.shiftSnapshot(plan.ID, shiftID)
	}

	// Delete the shift
	if err := s.db.DeleteShift(shiftID); err != nil {
		s.RespondWithError(w, NewAppError(
			ErrDatabaseError,
			"Failed to delete shift",
			http.StatusInternalServerError,
			err,
		))
		return
	}

	s.notifyPlanChanged(plan.ID, scopeShifts)
	if s.auth.Enabled {
		s.recordActivity(plan.ID, s.activityEntry(r, db.ActivityShiftDeleted, &snap, "", true))
	}

	// Track metrics
	shiftsDeletedTotal.WithLabelValues(planLabel(plan)).Inc()

	s.respondNoContent(w)
}

// handleLockShift locks a shift
func (s *Server) handleLockShift(w http.ResponseWriter, r *http.Request) {
	// Get plan and shift ID
	plan, ok := s.getPlanByToken(w, r)
	if !ok {
		return
	}

	shiftID, ok := s.getShiftID(w, r)
	if !ok {
		return
	}

	// Verify shift belongs to plan
	if !s.verifyShiftOwnership(w, shiftID, plan.ID) {
		return
	}

	// Lock the shift
	if err := s.db.LockShift(shiftID); err != nil {
		s.RespondWithError(w, NewAppError(
			ErrDatabaseError,
			"Failed to lock shift",
			http.StatusInternalServerError,
			err,
		))
		return
	}

	s.notifyPlanChanged(plan.ID, scopeShifts)
	if s.auth.Enabled {
		snap := s.shiftSnapshot(plan.ID, shiftID)
		s.recordActivity(plan.ID, s.activityEntry(r, db.ActivityLock, &snap, "", true))
	}
	s.respondNoContent(w)
}

// handleUnlockShift unlocks a shift
func (s *Server) handleUnlockShift(w http.ResponseWriter, r *http.Request) {
	// Get plan and shift ID
	plan, ok := s.getPlanByToken(w, r)
	if !ok {
		return
	}

	shiftID, ok := s.getShiftID(w, r)
	if !ok {
		return
	}

	// Verify shift belongs to plan
	if !s.verifyShiftOwnership(w, shiftID, plan.ID) {
		return
	}

	// Unlock the shift
	if err := s.db.UnlockShift(shiftID); err != nil {
		s.RespondWithError(w, NewAppError(
			ErrDatabaseError,
			"Failed to unlock shift",
			http.StatusInternalServerError,
			err,
		))
		return
	}

	s.notifyPlanChanged(plan.ID, scopeShifts)
	if s.auth.Enabled {
		snap := s.shiftSnapshot(plan.ID, shiftID)
		s.recordActivity(plan.ID, s.activityEntry(r, db.ActivityUnlock, &snap, "", true))
	}
	s.respondNoContent(w)
}

// handleBatchCreateShifts creates multiple shifts in a single operation
func (s *Server) handleBatchCreateShifts(w http.ResponseWriter, r *http.Request) {
	// Get plan
	plan, ok := s.getPlanByToken(w, r)
	if !ok {
		return
	}

	// Parse request
	var req model.BatchShiftCreateRequest
	if !s.parseJSONTimes(w, r, &req) {
		return
	}

	// Validate request (including plan date range check)
	if result := validation.ValidateBatchShiftCreateRequestWithPlanDates(&req, plan.StartDate, plan.EndDate, plan.DayBoundaryTime); result.HasErrors() {
		s.respondValidationError(w, result)
		return
	}

	// Map to DB models
	newShifts := BatchShiftCreateRequestToNewShifts(req.Shifts)

	// Validate the per-shift overrides like the single create does
	overrides := validation.NewResult()
	for i := range newShifts {
		overrides.MergeWithPrefix(validateShiftOverrides(&newShifts[i], plan), "shifts["+strconv.Itoa(i)+"].")
	}
	if overrides.HasErrors() {
		s.respondValidationError(w, overrides)
		return
	}

	// Call DB layer
	result, err := s.db.CreateShiftsBatch(newShifts, plan.ID)
	if err != nil {
		s.RespondWithError(w, NewAppError(
			ErrDatabaseError,
			"Failed to create shifts",
			http.StatusInternalServerError,
			err,
		))
		return
	}

	// Track metrics for successful creations
	shiftsCreatedTotal.WithLabelValues(planLabel(plan)).Add(float64(len(result.Success)))
	s.notifyPlanChanged(plan.ID, scopeShifts)

	// Map response
	response := BatchCreateResultToResponse(result)
	s.respondJSON(w, response)
}

// handleBatchUpdateShifts updates multiple shifts in a single operation
func (s *Server) handleBatchUpdateShifts(w http.ResponseWriter, r *http.Request) {
	// Get plan
	plan, ok := s.getPlanByToken(w, r)
	if !ok {
		return
	}

	// Parse request
	var req model.BatchShiftUpdateRequest
	if !s.parseJSONTimes(w, r, &req) {
		return
	}

	// Validate request (including plan date range check for items with start_time)
	if result := validation.ValidateBatchShiftUpdateRequestWithPlanDates(&req, plan.StartDate, plan.EndDate, plan.DayBoundaryTime); result.HasErrors() {
		s.respondValidationError(w, result)
		return
	}

	// Map to DB models
	updates := BatchShiftUpdateRequestToBatchUpdates(req.Shifts)

	// Call DB layer
	result, changes, err := s.db.UpdateShiftsBatch(updates, plan.ID)
	if err != nil {
		s.RespondWithError(w, NewAppError(
			ErrDatabaseError,
			"Failed to update shifts",
			http.StatusInternalServerError,
			err,
		))
		return
	}

	s.recordShiftTimes(r, plan.ID, changes...)
	s.notifyPlanChanged(plan.ID, scopeShifts)

	// Map response
	response := BatchUpdateResultToResponse(result)
	s.respondJSON(w, response)
}

// handleBatchDeleteShifts deletes multiple shifts in a single operation
func (s *Server) handleBatchDeleteShifts(w http.ResponseWriter, r *http.Request) {
	// Get plan
	plan, ok := s.getPlanByToken(w, r)
	if !ok {
		return
	}

	// Parse request
	var req model.BatchShiftDeleteRequest
	if !s.parseJSONTimes(w, r, &req) {
		return
	}

	// Validate request
	if result := validation.ValidateBatchShiftDeleteRequest(&req); result.HasErrors() {
		s.respondValidationError(w, result)
		return
	}

	// Call DB layer
	result, err := s.db.DeleteShiftsBatch(req.ShiftIDs, plan.ID)
	if err != nil {
		s.RespondWithError(w, NewAppError(
			ErrDatabaseError,
			"Failed to delete shifts",
			http.StatusInternalServerError,
			err,
		))
		return
	}

	// Track metrics for successful deletions
	shiftsDeletedTotal.WithLabelValues(planLabel(plan)).Add(float64(len(result.Success)))
	s.notifyPlanChanged(plan.ID, scopeShifts)

	// Map response
	response := BatchDeleteResultToResponse(result)
	s.respondJSON(w, response)
}

// emptyToNil turns an empty string pointer into nil (no experience level).
func emptyToNil(s *string) *string {
	if s != nil && *s == "" {
		return nil
	}
	return s
}

// validateShiftOverrides validates the coordination overrides of a shift.
func validateShiftOverrides(shift *db.NewShift, plan *db.ShiftPlan) *validation.Result {
	r := validation.NewResult()
	validation.ValidateShiftOverrides(shift.LoadFactor, shift.Popularity, shift.ExpMinCount, shift.ExpMinLevel, shift.Required, plan, r)
	return r
}
