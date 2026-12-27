package web

import (
	"errors"
	"fmt"
	"net/http"
	"strconv"

	"github.com/gorilla/mux"

	"github.com/72nd/shifts/internal/db"
	"github.com/72nd/shifts/internal/model"
	"github.com/72nd/shifts/internal/validation"
)

// itoa64 formats an ID as a decimal string.
func itoa64(id int64) string { return strconv.FormatInt(id, 10) }

// handleCoordinationPage renders the coordination page (admin only; the page checks the login in the browser).
func (s *Server) handleCoordinationPage(w http.ResponseWriter, r *http.Request) {
	plan, ok := s.getPlanByToken(w, r)
	if !ok {
		return
	}
	s.templates.render(w, r, "coordinate.html", map[string]interface{}{
		"plan": plan,
	})
}

// requireCoordination answers 409 and returns false when the plan has the coordination switch off.
func (s *Server) requireCoordination(w http.ResponseWriter, plan *db.ShiftPlan) bool {
	if plan.CoordinationEnabled {
		return true
	}
	s.RespondWithError(w, NewAppError(ErrCoordinationOff, "Coordination is switched off for this plan", http.StatusConflict, nil))
	return false
}

// handleApplyCoordination applies participation status changes atomically
func (s *Server) handleApplyCoordination(w http.ResponseWriter, r *http.Request) {
	plan, ok := s.getPlanByToken(w, r)
	if !ok {
		return
	}
	if !s.requireCoordination(w, plan) {
		return
	}
	var req model.CoordinationApplyRequest
	if !s.parseJSON(w, r, &req) {
		return
	}
	if result := validation.ValidateCoordinationApply(&req); result.HasErrors() {
		s.respondValidationError(w, result)
		return
	}
	ops := make([]db.CoordinationOp, len(req.Ops))
	for i, op := range req.Ops {
		ops[i] = db.CoordinationOp{ShiftID: op.ShiftID, Name: op.Name, Status: op.Status}
	}
	result, err := s.db.ApplyCoordinationOps(plan.ID, ops, req.Lock)
	if err != nil {
		if errors.Is(err, db.ErrNotFound) {
			s.RespondWithError(w, NewAppError(ErrResourceNotFound, "Shift not found", http.StatusNotFound, err))
			return
		}
		if errors.Is(err, db.ErrShiftPlaceholder) {
			s.RespondWithError(w, NewAppError(ErrShiftFull, "Shift is a placeholder without places", http.StatusConflict, err))
			return
		}
		s.RespondWithError(w, NewAppError(ErrDatabaseError, "Failed to apply operations", http.StatusInternalServerError, err))
		return
	}
	s.recordCoordination(r, plan.ID, ops, req.Lock)
	s.notifyPlanChanged(plan.ID, scopeParticipants)
	if len(req.Lock) > 0 {
		s.notifyPlanChanged(plan.ID, scopeShifts)
	}

	response := model.CoordinationApplyResponse{Applied: result.Applied, Created: make([]model.CoordinationCreated, len(result.Created))}
	for i, c := range result.Created {
		response.Created[i] = model.CoordinationCreated{ShiftID: c.ShiftID, ParticipantID: c.ParticipantID, Name: c.Name}
	}
	s.respondJSON(w, response)
}

// draftError maps database errors of the lab variants to HTTP responses.
func (s *Server) draftError(w http.ResponseWriter, err error, message string) {
	switch {
	case errors.Is(err, db.ErrNotFound):
		s.RespondWithError(w, NewAppError(ErrResourceNotFound, "Variant not found", http.StatusNotFound, err))
	case errors.Is(err, db.ErrInvalidShift):
		s.RespondWithError(w, NewAppError(ErrInvalidInput, "An operation refers to a shift that is not part of this plan", http.StatusBadRequest, err))
	case errors.Is(err, db.ErrLimitReached):
		s.RespondWithError(w, NewAppError(ErrLimitReached, fmt.Sprintf("At most %d variants per plan", db.MaxDraftsPerPlan), http.StatusConflict, err))
	default:
		s.RespondWithError(w, NewAppError(ErrDatabaseError, message, http.StatusInternalServerError, err))
	}
}

// getDraftID parses the variant ID from the URL path.
func (s *Server) getDraftID(w http.ResponseWriter, r *http.Request) (int64, bool) {
	id, err := strconv.ParseInt(mux.Vars(r)["id"], 10, 64)
	if err != nil {
		s.RespondWithError(w, NewAppError(ErrInvalidInput, "Invalid variant ID", http.StatusBadRequest, err))
		return 0, false
	}
	return id, true
}

// handleListDrafts lists the saved lab variants of a plan
func (s *Server) handleListDrafts(w http.ResponseWriter, r *http.Request) {
	plan, ok := s.getPlanByToken(w, r)
	if !ok {
		return
	}
	drafts, err := s.db.ListDrafts(plan.ID)
	if err != nil {
		s.draftError(w, err, "Failed to list variants")
		return
	}
	s.respondJSON(w, drafts)
}

// handleCreateDraft saves a new lab variant
func (s *Server) handleCreateDraft(w http.ResponseWriter, r *http.Request) {
	plan, ok := s.getPlanByToken(w, r)
	if !ok {
		return
	}
	if !s.requireCoordination(w, plan) {
		return
	}
	var req model.CoordinationDraftRequest
	if !s.parseJSON(w, r, &req) {
		return
	}
	if result := validation.ValidateCoordinationDraft(&req); result.HasErrors() {
		s.respondValidationError(w, result)
		return
	}
	draft, err := s.db.CreateDraft(plan.ID, req.Name, req.Ops)
	if err != nil {
		s.draftError(w, err, "Failed to create variant")
		return
	}
	s.respondJSON(w, draft)
}

// handleGetDraft returns one lab variant
func (s *Server) handleGetDraft(w http.ResponseWriter, r *http.Request) {
	plan, ok := s.getPlanByToken(w, r)
	if !ok {
		return
	}
	id, ok := s.getDraftID(w, r)
	if !ok {
		return
	}
	draft, err := s.db.GetDraft(plan.ID, id)
	if err != nil {
		s.draftError(w, err, "Failed to read variant")
		return
	}
	s.respondJSON(w, draft)
}

// handleUpdateDraft replaces a lab variant
func (s *Server) handleUpdateDraft(w http.ResponseWriter, r *http.Request) {
	plan, ok := s.getPlanByToken(w, r)
	if !ok {
		return
	}
	if !s.requireCoordination(w, plan) {
		return
	}
	id, ok := s.getDraftID(w, r)
	if !ok {
		return
	}
	var req model.CoordinationDraftRequest
	if !s.parseJSON(w, r, &req) {
		return
	}
	if result := validation.ValidateCoordinationDraft(&req); result.HasErrors() {
		s.respondValidationError(w, result)
		return
	}
	draft, err := s.db.UpdateDraft(plan.ID, id, req.Name, req.Ops, req.Applied)
	if err != nil {
		s.draftError(w, err, "Failed to update variant")
		return
	}
	s.respondJSON(w, draft)
}

// handleDeleteDraft deletes a lab variant
func (s *Server) handleDeleteDraft(w http.ResponseWriter, r *http.Request) {
	plan, ok := s.getPlanByToken(w, r)
	if !ok {
		return
	}
	id, ok := s.getDraftID(w, r)
	if !ok {
		return
	}
	if err := s.db.DeleteDraft(plan.ID, id); err != nil {
		s.draftError(w, err, "Failed to delete variant")
		return
	}
	s.respondNoContent(w)
}
