package web

import (
	"errors"
	"net/http"

	"github.com/72nd/shifts/internal/db"
	"github.com/72nd/shifts/internal/model"
	"github.com/72nd/shifts/internal/util"
	"github.com/72nd/shifts/internal/validation"
	"github.com/gorilla/mux"
)

// peopleError maps database errors of the people operations to a response.
func (s *Server) peopleError(w http.ResponseWriter, err error, message string) {
	switch {
	case errors.Is(err, db.ErrPersonNotFound):
		s.RespondWithError(w, NewAppError(ErrResourceNotFound, "Person not found", http.StatusNotFound, err))
	case errors.Is(err, db.ErrPersonExists):
		s.RespondWithError(w, NewAppError(ErrPersonExists, "A person with this name already exists", http.StatusConflict, err))
	default:
		s.RespondWithError(w, NewAppError(ErrDatabaseError, message, http.StatusInternalServerError, err))
	}
}

// handleListPeople returns the stored person rows
func (s *Server) handleListPeople(w http.ResponseWriter, r *http.Request) {
	plan, ok := s.getPlanByToken(w, r)
	if !ok {
		return
	}
	people, err := s.db.ListPeople(plan.ID)
	if err != nil {
		s.peopleError(w, err, "Failed to list people")
		return
	}
	response := make([]model.PersonResponse, len(people))
	for i := range people {
		response[i] = PersonToResponse(&people[i])
	}
	s.respondJSON(w, response)
}

// handleUpsertPerson creates or replaces a person
func (s *Server) handleUpsertPerson(w http.ResponseWriter, r *http.Request) {
	plan, ok := s.getPlanByToken(w, r)
	if !ok {
		return
	}
	var req model.PersonWriteRequest
	if !s.parseJSONTimes(w, r, &req) {
		return
	}
	if result := validation.ValidatePersonWrite(&req, plan.Fields); result.HasErrors() {
		s.respondValidationError(w, result)
		return
	}
	person, err := s.db.UpsertPerson(plan.ID, db.PlanPersonWrite{
		Name:            req.Name,
		AvailableFrom:   req.AvailableFrom,
		AvailableUntil:  req.AvailableUntil,
		TargetMinutes:   req.TargetMinutes,
		PrefersLongDays: req.PrefersLongDays,
		Values:          req.Values,
	})
	if err != nil {
		s.peopleError(w, err, "Failed to save person")
		return
	}
	s.notifyPlanChanged(plan.ID, scopeParticipants)
	s.respondJSON(w, PersonToResponse(person))
}

// handleImportPeople creates people from a list of names
func (s *Server) handleImportPeople(w http.ResponseWriter, r *http.Request) {
	plan, ok := s.getPlanByToken(w, r)
	if !ok {
		return
	}
	var req model.PeopleImportRequest
	if !s.parseJSON(w, r, &req) {
		return
	}
	names, result := validation.ValidatePeopleNames(req.Names, util.PersonKey)
	if result.HasErrors() {
		s.respondValidationError(w, result)
		return
	}
	created, skipped, err := s.db.ImportPeople(plan.ID, names)
	if err != nil {
		s.peopleError(w, err, "Failed to import people")
		return
	}
	if created > 0 {
		s.notifyPlanChanged(plan.ID, scopeParticipants)
	}
	s.respondJSON(w, model.PeopleImportResponse{Created: created, Skipped: skipped})
}

// handleRenamePerson renames or merges a person
func (s *Server) handleRenamePerson(w http.ResponseWriter, r *http.Request) {
	plan, ok := s.getPlanByToken(w, r)
	if !ok {
		return
	}
	var req model.PersonRenameRequest
	if !s.parseJSON(w, r, &req) {
		return
	}
	result := validation.NewResult()
	to, nr := validation.ValidateParticipantName(req.To)
	result.MergeWithPrefix(nr, "to.")
	from, nr := validation.ValidateParticipantName(req.From)
	result.MergeWithPrefix(nr, "from.")
	if result.HasErrors() {
		s.respondValidationError(w, result)
		return
	}
	if err := s.db.RenamePerson(plan.ID, from, to, req.Merge); err != nil {
		s.peopleError(w, err, "Failed to rename person")
		return
	}
	s.notifyPlanChanged(plan.ID, scopeParticipants)
	s.respondOK(w)
}

// handleDeletePerson deletes the stored data of a person
func (s *Server) handleDeletePerson(w http.ResponseWriter, r *http.Request) {
	plan, ok := s.getPlanByToken(w, r)
	if !ok {
		return
	}
	if err := s.db.DeletePerson(plan.ID, mux.Vars(r)["key"]); err != nil {
		s.peopleError(w, err, "Failed to delete person")
		return
	}
	s.notifyPlanChanged(plan.ID, scopeParticipants)
	s.respondNoContent(w)
}

// handleLookupPerson returns what a person entered themselves and the admin values they may see
func (s *Server) handleLookupPerson(w http.ResponseWriter, r *http.Request) {
	plan, ok := s.getPlanByToken(w, r)
	if !ok {
		return
	}
	name, result := validation.ValidateParticipantName(r.URL.Query().Get("name"))
	if result.HasErrors() {
		s.respondValidationError(w, result)
		return
	}
	person, err := s.db.GetPersonByName(plan.ID, name)
	if err != nil {
		s.peopleError(w, err, "Failed to look up person")
		return
	}
	response := model.PersonLookupResponse{Values: map[string]any{}}
	if person != nil {
		response.Exists = true
		if plan.AttendanceMode == "participant" {
			response.AvailableFrom = person.AvailableFrom
			response.AvailableUntil = person.AvailableUntil
		}
		for _, f := range plan.Fields {
			visible := plan.CoordinationEnabled && f.VisibleToParticipants
			if f.EditableBy != db.EditableParticipant && !visible {
				continue
			}
			key := itoa64(f.ID)
			if v, ok := person.Values[key]; ok {
				response.Values[key] = v
			}
		}
	}
	s.respondJSON(w, response)
}
