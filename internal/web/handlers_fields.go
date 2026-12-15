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

// getFieldID parses the field ID from the URL path.
func (s *Server) getFieldID(w http.ResponseWriter, r *http.Request) (int64, bool) {
	id, err := strconv.ParseInt(mux.Vars(r)["fieldId"], 10, 64)
	if err != nil {
		s.RespondWithError(w, NewAppError(ErrInvalidInput, "Invalid field ID", http.StatusBadRequest, err))
		return 0, false
	}
	return id, true
}

// fieldError maps database errors of the field operations to a response.
func (s *Server) fieldError(w http.ResponseWriter, err error, message string) {
	if errors.Is(err, db.ErrFieldNotFound) {
		s.RespondWithError(w, NewAppError(ErrResourceNotFound, "Field not found", http.StatusNotFound, err))
		return
	}
	s.RespondWithError(w, NewAppError(ErrDatabaseError, message, http.StatusInternalServerError, err))
}

// handleCreateField creates a person field
func (s *Server) handleCreateField(w http.ResponseWriter, r *http.Request) {
	plan, ok := s.getPlanByToken(w, r)
	if !ok {
		return
	}
	var req model.PlanFieldRequest
	if !s.parseJSON(w, r, &req) {
		return
	}
	if result := validation.ValidatePlanField(&req, plan.IsMultilingual, true); result.HasErrors() {
		s.respondValidationError(w, result)
		return
	}
	field, err := s.db.CreatePlanField(plan.ID, PlanFieldRequestToNew(&req))
	if err != nil {
		s.fieldError(w, err, "Failed to create field")
		return
	}
	s.notifyPlanChanged(plan.ID, scopePlan)
	s.respondJSON(w, PlanFieldToResponse(field))
}

// handleUpdateField updates a person field
func (s *Server) handleUpdateField(w http.ResponseWriter, r *http.Request) {
	plan, ok := s.getPlanByToken(w, r)
	if !ok {
		return
	}
	fieldID, ok := s.getFieldID(w, r)
	if !ok {
		return
	}
	current := validation.FindField(plan.Fields, fieldID)
	if current == nil {
		s.RespondWithError(w, NewAppError(ErrResourceNotFound, "Field not found", http.StatusNotFound, nil))
		return
	}
	var req model.PlanFieldRequest
	if !s.parseJSON(w, r, &req) {
		return
	}
	req.Kind = current.Kind // the kind cannot change
	if result := validation.ValidatePlanField(&req, plan.IsMultilingual, false); result.HasErrors() {
		s.respondValidationError(w, result)
		return
	}
	field, err := s.db.UpdatePlanField(plan.ID, fieldID, PlanFieldRequestToNew(&req))
	if err != nil {
		s.fieldError(w, err, "Failed to update field")
		return
	}
	s.notifyPlanChanged(plan.ID, scopePlan)
	s.respondJSON(w, PlanFieldToResponse(field))
}

// handleDeleteField deletes a person field
func (s *Server) handleDeleteField(w http.ResponseWriter, r *http.Request) {
	plan, ok := s.getPlanByToken(w, r)
	if !ok {
		return
	}
	fieldID, ok := s.getFieldID(w, r)
	if !ok {
		return
	}
	if err := s.db.DeletePlanField(plan.ID, fieldID); err != nil {
		s.fieldError(w, err, "Failed to delete field")
		return
	}
	s.notifyPlanChanged(plan.ID, scopePlan)
	s.respondNoContent(w)
}

// handleUpdateFieldOrder sets the order of the person fields
func (s *Server) handleUpdateFieldOrder(w http.ResponseWriter, r *http.Request) {
	plan, ok := s.getPlanByToken(w, r)
	if !ok {
		return
	}
	var req model.FieldOrderRequest
	if !s.parseJSON(w, r, &req) {
		return
	}
	if err := s.db.UpdatePlanFieldOrder(plan.ID, req.FieldIDs); err != nil {
		s.fieldError(w, err, "Failed to update field order")
		return
	}
	s.notifyPlanChanged(plan.ID, scopePlan)
	s.respondOK(w)
}
