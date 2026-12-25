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

func programRules(plan *db.ShiftPlan) validation.ProgramRules {
	return validation.ProgramRules{
		Start: plan.StartDate, End: plan.EndDate, Boundary: plan.DayBoundaryTime, Multilingual: plan.IsMultilingual,
	}
}

// handleGetProgram lists the program items of a plan. It is open: participants see the program.
func (s *Server) handleGetProgram(w http.ResponseWriter, r *http.Request) {
	plan, ok := s.getPlanByToken(w, r)
	if !ok || s.notModified(w, r, plan.ID) {
		return
	}
	items, err := s.db.ListProgram(plan.ID)
	if err != nil {
		s.respondProgramError(w, err)
		return
	}
	s.respondJSON(w, items)
}

func (s *Server) handleCreateProgramItem(w http.ResponseWriter, r *http.Request) {
	plan, ok := s.getPlanByToken(w, r)
	if !ok {
		return
	}
	var req model.ProgramItemRequest
	if !s.parseJSONTimes(w, r, &req) {
		return
	}
	if result := validation.ValidateProgramItem(&req, programRules(plan)); result.HasErrors() {
		s.respondValidationError(w, result)
		return
	}
	items, err := s.db.CreateProgramItems(plan.ID, []model.ProgramItemRequest{req})
	if err != nil {
		s.respondProgramError(w, err)
		return
	}
	s.notifyPlanChanged(plan.ID, scopeProgram)
	s.respondJSON(w, items[0])
}

// handleUpdateProgramItem replaces one item.
func (s *Server) handleUpdateProgramItem(w http.ResponseWriter, r *http.Request) {
	plan, id, ok := s.programItemFromPath(w, r)
	if !ok {
		return
	}
	var req model.ProgramItemRequest
	if !s.parseJSONTimes(w, r, &req) {
		return
	}
	if result := validation.ValidateProgramItem(&req, programRules(plan)); result.HasErrors() {
		s.respondValidationError(w, result)
		return
	}
	items, err := s.db.UpdateProgramItems(plan.ID, []model.ProgramItemPatch{{
		ID: id, StartTime: &req.StartTime, Duration: &req.Duration, TitleDE: &req.TitleDE, TitleEN: &req.TitleEN,
		DescriptionDE: &req.DescriptionDE, DescriptionEN: &req.DescriptionEN, LinkURL: &req.LinkURL,
		LinkLabelDE: &req.LinkLabelDE, LinkLabelEN: &req.LinkLabelEN,
		Link2URL: &req.Link2URL, Link2LabelDE: &req.Link2LabelDE, Link2LabelEN: &req.Link2LabelEN,
		ExternalID: req.ExternalID,
		TypeIDs:    req.TypeIDs,
	}})
	if err != nil {
		s.respondProgramError(w, err)
		return
	}
	s.notifyPlanChanged(plan.ID, scopeProgram)
	s.respondJSON(w, items[0])
}

func (s *Server) handleDeleteProgramItem(w http.ResponseWriter, r *http.Request) {
	plan, id, ok := s.programItemFromPath(w, r)
	if !ok {
		return
	}
	if err := s.db.DeleteProgramItems(plan.ID, []int64{id}); err != nil {
		s.respondProgramError(w, err)
		return
	}
	s.notifyPlanChanged(plan.ID, scopeProgram)
	s.respondNoContent(w)
}

func (s *Server) handleBatchCreateProgram(w http.ResponseWriter, r *http.Request) {
	plan, ok := s.getPlanByToken(w, r)
	if !ok {
		return
	}
	var req model.BatchProgramCreateRequest
	if !s.parseJSONTimes(w, r, &req) {
		return
	}
	if result := validation.ValidateProgramBatch(&req, programRules(plan)); result.HasErrors() {
		s.respondValidationError(w, result)
		return
	}
	items, err := s.db.CreateProgramItems(plan.ID, req.Items)
	if err != nil {
		s.respondProgramError(w, err)
		return
	}
	s.notifyPlanChanged(plan.ID, scopeProgram)
	s.respondJSON(w, model.BatchProgramCreateResponse{Created: items})
}

func (s *Server) handleBatchUpdateProgram(w http.ResponseWriter, r *http.Request) {
	plan, ok := s.getPlanByToken(w, r)
	if !ok {
		return
	}
	var req model.BatchProgramUpdateRequest
	if !s.parseJSONTimes(w, r, &req) {
		return
	}
	if result := validation.ValidateProgramPatches(&req, programRules(plan)); result.HasErrors() {
		s.respondValidationError(w, result)
		return
	}
	items, err := s.db.UpdateProgramItems(plan.ID, req.Items)
	if err != nil {
		s.respondProgramError(w, err)
		return
	}
	s.notifyPlanChanged(plan.ID, scopeProgram)
	s.respondJSON(w, model.BatchProgramUpdateResponse{Updated: items})
}

func (s *Server) handleBatchDeleteProgram(w http.ResponseWriter, r *http.Request) {
	plan, ok := s.getPlanByToken(w, r)
	if !ok {
		return
	}
	var req model.BatchProgramDeleteRequest
	if !s.parseJSON(w, r, &req) {
		return
	}
	if result := validation.ValidateProgramDelete(&req); result.HasErrors() {
		s.respondValidationError(w, result)
		return
	}
	if err := s.db.DeleteProgramItems(plan.ID, req.IDs); err != nil {
		s.respondProgramError(w, err)
		return
	}
	s.notifyPlanChanged(plan.ID, scopeProgram)
	s.respondJSON(w, model.BatchProgramDeleteResponse{Deleted: req.IDs})
}

func (s *Server) programItemFromPath(w http.ResponseWriter, r *http.Request) (*db.ShiftPlan, int64, bool) {
	plan, ok := s.getPlanByToken(w, r)
	if !ok {
		return nil, 0, false
	}
	id, err := strconv.ParseInt(mux.Vars(r)["itemId"], 10, 64)
	if err != nil {
		s.RespondWithError(w, NewAppError(ErrInvalidInput, "Invalid program item ID", http.StatusBadRequest, err))
		return nil, 0, false
	}
	return plan, id, true
}

// respondProgramError answers 404 with the unknown item or type, 409 for a taken external ID and
// anything else as a database error.
func (s *Server) respondProgramError(w http.ResponseWriter, err error) {
	if errors.Is(err, db.ErrNotFound) {
		s.RespondWithError(w, NewAppError(ErrResourceNotFound, err.Error(), http.StatusNotFound, err))
		return
	}
	if errors.Is(err, db.ErrExternalIDExists) {
		s.RespondWithError(w, NewAppError(ErrInvalidInput, err.Error(), http.StatusConflict, err))
		return
	}
	s.RespondWithError(w, NewAppError(ErrDatabaseError, "Failed to access the program", http.StatusInternalServerError, err))
}
