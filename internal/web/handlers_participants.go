package web

import (
	"errors"
	"net/http"
	"strconv"

	"github.com/72nd/shifts/internal/db"
	"github.com/72nd/shifts/internal/model"
	"github.com/72nd/shifts/internal/validation"
	"github.com/gorilla/mux"
)

// handleAddParticipant adds a participant to a shift
func (s *Server) handleAddParticipant(w http.ResponseWriter, r *http.Request) {
	if !s.allowJoin(w, r) {
		return
	}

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

	// Get shift to check if locked
	shift, ok := s.getShiftByID(w, shiftID)
	if !ok {
		return
	}

	// If shift is locked, verify admin access
	if !s.verifyAdminForLockedShift(w, r, shift, plan) {
		return
	}

	// Parse request body
	var data model.AddParticipantRequest
	if !s.parseJSONTimes(w, r, &data) {
		return
	}

	// Validate and sanitize the name
	name, result := validation.ValidateParticipantName(data.Name)
	if result.HasErrors() {
		s.respondValidationError(w, result)
		return
	}

	personInput, ok := s.preparePersonInput(w, plan, name, data.Person)
	if !ok {
		return
	}

	// Add participant
	participant, err := s.db.AddParticipant(shiftID, name, personInput, shift.IsLocked)
	if err != nil {
		if errors.Is(err, db.ErrParticipantDeclined) {
			participantJoinsTotal.WithLabelValues(planLabel(plan), "failure").Inc()
			participantJoinsFailedTotal.WithLabelValues(planLabel(plan), "declined").Inc()

			s.RespondWithError(w, NewAppError(
				ErrParticipantDeclined,
				"You are already listed as not selected for this shift. Please contact the coordination team.",
				http.StatusConflict,
				err,
			))
			return
		}

		if errors.Is(err, db.ErrShiftLocked) {
			participantJoinsTotal.WithLabelValues(planLabel(plan), "failure").Inc()
			participantJoinsFailedTotal.WithLabelValues(planLabel(plan), "locked").Inc()

			s.RespondWithError(w, NewAppError(
				ErrUnauthorized,
				"Shift is locked - admin access required",
				http.StatusForbidden,
				err,
			))
			return
		}

		// Handle specific errors
		if errors.Is(err, db.ErrShiftFull) {
			// Track failed join due to capacity
			participantJoinsTotal.WithLabelValues(planLabel(plan), "failure").Inc()
			participantJoinsFailedTotal.WithLabelValues(planLabel(plan), "capacity").Inc()

			s.RespondWithError(w, NewAppError(
				ErrShiftFull,
				"Shift is already full",
				http.StatusConflict,
				err,
			))
			return
		}

		if errors.Is(err, db.ErrParticipantExists) {
			// Track failed join due to duplicate name
			participantJoinsTotal.WithLabelValues(planLabel(plan), "failure").Inc()
			participantJoinsFailedTotal.WithLabelValues(planLabel(plan), "duplicate").Inc()

			s.RespondWithError(w, NewAppError(
				ErrDuplicateName,
				"Name already taken",
				http.StatusConflict,
				err,
			))
			return
		}

		// Track other failures
		participantJoinsTotal.WithLabelValues(planLabel(plan), "failure").Inc()
		participantJoinsFailedTotal.WithLabelValues(planLabel(plan), "error").Inc()

		s.RespondWithError(w, NewAppError(
			ErrInternalError,
			"Failed to add participant",
			http.StatusInternalServerError,
			err,
		))
		return
	}

	// Track successful join
	participantJoinsTotal.WithLabelValues(planLabel(plan), "success").Inc()
	if s.auth.Enabled {
		snap := s.shiftSnapshot(plan.ID, shiftID)
		s.recordActivity(plan.ID, s.activityEntry(r, db.ActivitySignup, &snap, participant.Name, s.isAdminRequest(r, plan)))
	}
	s.notifyPlanChanged(plan.ID, scopeParticipants)

	s.respondJSON(w, participant)
}

// handleBatchAddParticipants signs up several people for shifts in one request (admin).
// Items are independent, see db.AddParticipantsBatch.
func (s *Server) handleBatchAddParticipants(w http.ResponseWriter, r *http.Request) {
	plan, ok := s.getPlanByToken(w, r)
	if !ok {
		return
	}

	var req model.BatchParticipantRequest
	if !s.parseJSONTimes(w, r, &req) {
		return
	}
	if result := validation.ValidateBatchParticipantRequest(&req); result.HasErrors() {
		s.respondValidationError(w, result)
		return
	}

	items := make([]db.BatchSignup, len(req.Participants))
	for i, p := range req.Participants {
		items[i] = db.BatchSignup{ShiftID: p.ShiftID, Name: p.Name}
	}
	result, err := s.db.AddParticipantsBatch(items, plan.ID)
	if err != nil {
		s.RespondWithError(w, NewAppError(ErrDatabaseError, "Failed to add participants", http.StatusInternalServerError, err))
		return
	}

	response := model.BatchParticipantResponse{
		Added:  make([]model.BatchParticipantAdded, len(result.Success)),
		Failed: result.Failed,
	}
	for i, added := range result.Success {
		response.Added[i] = model.BatchParticipantAdded{
			Index:       added.Index,
			ShiftID:     added.ShiftID,
			Participant: ParticipantToResponse(added.Participant),
		}
		participantJoinsTotal.WithLabelValues(planLabel(plan), "success").Inc()
		if s.auth.Enabled {
			snap := s.shiftSnapshot(plan.ID, added.ShiftID)
			s.recordActivity(plan.ID, s.activityEntry(r, db.ActivitySignup, &snap, added.Participant.Name, true))
		}
	}
	if len(result.Success) > 0 {
		s.notifyPlanChanged(plan.ID, scopeParticipants)
	}
	s.respondJSON(w, response)
}

// handleRemoveParticipant removes a participant from a shift
func (s *Server) handleRemoveParticipant(w http.ResponseWriter, r *http.Request) {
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

	// Get shift to check if locked
	shift, ok := s.getShiftByID(w, shiftID)
	if !ok {
		return
	}

	// If shift is locked, verify admin access
	if !s.verifyAdminForLockedShift(w, r, shift, plan) {
		return
	}

	// Parse participant ID
	vars := mux.Vars(r)
	participantID, err := strconv.ParseInt(vars["participantId"], 10, 64)
	if err != nil {
		s.RespondWithError(w, NewAppError(
			ErrInvalidInput,
			"Invalid participant ID",
			http.StatusBadRequest,
			err,
		))
		return
	}

	// Get participants to find the name
	participants, err := s.db.GetParticipantsByShift(shiftID)
	if err != nil {
		s.RespondWithError(w, NewAppError(
			ErrDatabaseError,
			"Failed to get participants",
			http.StatusInternalServerError,
			err,
		))
		return
	}

	// Find the participant with the matching ID
	var participantName string
	var participantStatus string
	for _, p := range participants {
		if p.ID == participantID {
			participantName = p.Name
			participantStatus = p.Status
			break
		}
	}

	if participantName == "" {
		s.RespondWithError(w, NewAppError(
			ErrResourceNotFound,
			"Participant not found",
			http.StatusNotFound,
			nil,
		))
		return
	}

	// Declined participations are fairness information: only the admin may remove them
	if participantStatus == db.StatusDeclined &&
		!s.requireAdminForbidden(w, r, plan, "Declined participations can only be removed by the admin") {
		return
	}

	// Remove the participant
	if err := s.db.RemoveParticipant(shiftID, participantName, shift.IsLocked); err != nil {
		if errors.Is(err, db.ErrShiftLocked) {
			s.RespondWithError(w, NewAppError(
				ErrUnauthorized,
				"Shift is locked - admin access required",
				http.StatusForbidden,
				err,
			))
			return
		}
		s.RespondWithError(w, NewAppError(
			ErrInternalError,
			"Failed to remove participant",
			http.StatusInternalServerError,
			err,
		))
		return
	}

	// Track metrics
	participantRemovalsTotal.WithLabelValues(planLabel(plan)).Inc()
	if s.auth.Enabled {
		snap := s.shiftSnapshot(plan.ID, shiftID)
		s.recordActivity(plan.ID, s.activityEntry(r, db.ActivityRemove, &snap, participantName, s.isAdminRequest(r, plan)))
	}
	s.notifyPlanChanged(plan.ID, scopeParticipants)

	s.respondNoContent(w)
}

// preparePersonInput validates the optional person details of a sign-up and checks that all
// required participant fields have a value afterwards (taking the person's stored values into
// account). It returns the input for AddParticipant (nil if there is nothing to store), or writes
// a 400 response and returns false.
func (s *Server) preparePersonInput(w http.ResponseWriter, plan *db.ShiftPlan, name string, in *model.PersonInput) (*db.PersonInput, bool) {
	// Without coordination the person fields are not asked: sent data is ignored, nothing is required.
	if !plan.CoordinationEnabled {
		return nil, true
	}

	r := validation.NewResult()
	var result *db.PersonInput

	existing, err := s.db.GetPersonByName(plan.ID, name)
	if err != nil {
		s.RespondWithError(w, NewAppError(ErrDatabaseError, "Failed to get person", http.StatusInternalServerError, err))
		return nil, false
	}
	merged := map[string]any{}
	var from, until = (*model.DateTime)(nil), (*model.DateTime)(nil)
	if existing != nil {
		for k, v := range existing.Values {
			merged[k] = v
		}
		from, until = existing.AvailableFrom, existing.AvailableUntil
	}

	if in != nil {
		result = &db.PersonInput{}
		if in.AvailableFrom != nil || in.AvailableUntil != nil {
			if plan.AttendanceMode != "participant" {
				r.AddInvalid("available_from", "Attendance is not asked from participants in this plan")
			}
			if in.AvailableFrom != nil {
				from = in.AvailableFrom
				result.AvailableFrom = in.AvailableFrom
			}
			if in.AvailableUntil != nil {
				until = in.AvailableUntil
				result.AvailableUntil = in.AvailableUntil
			}
			validation.ValidateAttendance(from, until, r)
		}
		values := validation.ValidateFieldValues(plan.Fields, in.Values, db.EditableParticipant, true, r)
		result.Values = values
		for k, v := range values {
			if v == nil {
				delete(merged, k)
			} else {
				merged[k] = v
			}
		}
	}
	validation.CheckRequiredFields(plan.Fields, merged, r)

	if r.HasErrors() {
		s.respondValidationError(w, r)
		return nil, false
	}
	return result, true
}
