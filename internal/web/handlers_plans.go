package web

import (
	"errors"
	"fmt"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/72nd/shifts/internal/db"
	"github.com/72nd/shifts/internal/export"
	"github.com/72nd/shifts/internal/model"
	"github.com/72nd/shifts/internal/validation"
)

func (s *Server) handleIndex(w http.ResponseWriter, r *http.Request) {
	s.templates.render(w, r, "index.html", nil)
}

// newShiftPlanPageData is passed to new.html (wrapped as template "Data").
type newShiftPlanPageData struct {
	// DefaultTimeZone is the IANA name preselected for new plans.
	DefaultTimeZone string
}

func (s *Server) handleNewShiftPlan(w http.ResponseWriter, r *http.Request) {
	s.templates.render(w, r, "new.html", newShiftPlanPageData{DefaultTimeZone: s.defaultZone})
}

// handleShiftPlanSuccess shows the plan link and admin password after creation. Both values arrive in the
// URL fragment (#url=...&password=...), which browsers do not send to the server, so the password does not
// end up in access logs or in a Referer header. The page script reads and checks them.
func (s *Server) handleShiftPlanSuccess(w http.ResponseWriter, r *http.Request) {
	s.templates.render(w, r, "success.html", nil)
}

// handleCreateShiftPlan creates a new shift plan
func (s *Server) handleCreateShiftPlan(w http.ResponseWriter, r *http.Request) {
	if !s.allowPlanCreate(w, r) {
		return
	}
	var req model.CreateShiftPlanRequest
	if !s.parseJSONTimes(w, r, &req) {
		return
	}

	// Validate and sanitize input
	if result := validation.ValidateCreateShiftPlanRequest(&req); result.HasErrors() {
		s.respondValidationError(w, result)
		return
	}

	// Convert to db model
	plan := CreateShiftPlanRequestToNew(&req)

	// Create plan
	createdPlan, err := s.db.CreateShiftPlan(plan)
	if err != nil {
		s.RespondWithError(w, NewAppError(
			ErrDatabaseError,
			"Failed to create plan",
			http.StatusInternalServerError,
			err,
		))
		return
	}

	// Track metrics
	shiftPlansCreatedTotal.Inc()

	// Return response DTO
	response := model.CreateShiftPlanResponse{
		Token:    createdPlan.Token,
		URL:      fmt.Sprintf("/plans/%s", createdPlan.Token),
		Password: createdPlan.AdminPassword,
	}

	s.respondJSON(w, response)
}

// handleGetShiftPlan retrieves a shift plan by token
func (s *Server) handleGetShiftPlan(w http.ResponseWriter, r *http.Request) {
	plan, ok := s.getPlanByToken(w, r)
	if !ok {
		return
	}
	if s.notModified(w, r, plan.ID) {
		return
	}

	// Convert to response DTO
	response := ShiftPlanToResponse(plan)
	s.respondJSON(w, response)
}

// viewShiftPlanPageData is passed to view.html (wrapped as template "Data").
type viewShiftPlanPageData struct {
	Plan        *db.ShiftPlan
	DefaultView string
}

// HasInfo reports whether the plan has anything for the info button: links, a description in any language
// or the collaborative mode. The client getter hasPlanInfo (shift-plan-view.js) must use the same definition.
func (d viewShiftPlanPageData) HasInfo() bool { return planHasInfo(d.Plan) }

func planHasInfo(p *db.ShiftPlan) bool {
	return len(p.Links) > 0 || p.DescriptionEN != "" ||
		(p.DescriptionDE != nil && *p.DescriptionDE != "") || p.CollaborativeMode
}

func (s *Server) handleViewShiftPlan(w http.ResponseWriter, r *http.Request) {
	plan, ok := s.getPlanByToken(w, r)
	if !ok {
		return
	}

	s.templates.render(w, r, "view.html", viewShiftPlanPageData{
		Plan:        plan,
		DefaultView: s.defaultView,
	})
}

func (s *Server) handleShiftPlanStats(w http.ResponseWriter, r *http.Request) {
	plan, ok := s.getPlanByToken(w, r)
	if !ok {
		return
	}

	s.templates.render(w, r, "stats.html", map[string]interface{}{
		"plan": plan,
	})
}

// handleGetShiftPlanStats retrieves statistics for a shift plan
func (s *Server) handleGetShiftPlanStats(w http.ResponseWriter, r *http.Request) {
	plan, ok := s.getPlanByToken(w, r)
	if !ok {
		return
	}

	// Get statistics
	stats, err := s.db.GetShiftPlanStats(plan.ID)
	if err != nil {
		s.RespondWithError(w, NewAppError(
			ErrDatabaseError,
			"Failed to get statistics",
			http.StatusInternalServerError,
			err,
		))
		return
	}

	// Convert to response DTO
	response := StatsToResponse(stats)
	s.respondJSON(w, response)
}

// handleUpdateShiftTypeOrder updates the sort order of shift types
func (s *Server) handleUpdateShiftTypeOrder(w http.ResponseWriter, r *http.Request) {
	plan, ok := s.getPlanByToken(w, r)
	if !ok {
		return
	}

	// Parse request body
	var data struct {
		TypeIDs []int64 `json:"type_ids"`
	}
	if !s.parseJSON(w, r, &data) {
		return
	}

	// Update type order
	if err := s.db.UpdateShiftTypeOrder(plan.ID, data.TypeIDs); err != nil {
		s.RespondWithError(w, NewAppError(
			ErrDatabaseError,
			"Failed to update shift type order",
			http.StatusInternalServerError,
			err,
		))
		return
	}

	s.notifyPlanChanged(plan.ID, scopeTypes)
	s.respondOK(w)
}

// handleUpdateShiftPlan updates an existing shift plan
func (s *Server) handleUpdateShiftPlan(w http.ResponseWriter, r *http.Request) {
	plan, ok := s.getPlanByToken(w, r)
	if !ok {
		return
	}

	// Verify admin token
	if !s.verifyAdminToken(w, r, plan) {
		return
	}

	// Parse request body
	var req model.ShiftPlanUpdateRequest
	if !s.parseJSONTimes(w, r, &req) {
		return
	}

	// Validate and sanitize input
	if result := validation.ValidateShiftPlanUpdate(&req); result.HasErrors() {
		s.respondValidationError(w, result)
		return
	}

	if req.AttendanceMode != "" {
		if result := validation.ValidateCoordinationSettings(&req, plan.Fields); result.HasErrors() {
			s.respondValidationError(w, result)
			return
		}
	}

	// Convert to db model
	updateData := UpdateShiftPlanRequestToNew(&req)

	// Update plan
	updatedPlan, err := s.db.UpdateShiftPlan(plan.Token, updateData)
	if err != nil {
		s.RespondWithError(w, NewAppError(
			ErrDatabaseError,
			"Failed to update plan",
			http.StatusInternalServerError,
			err,
		))
		return
	}

	s.notifyPlanChanged(plan.ID, scopePlan)

	// Convert to response DTO
	updatedPlan.Fields = plan.Fields
	response := ShiftPlanToResponse(updatedPlan)
	s.respondJSON(w, response)
}

// handleExportPlan handles the export of a shift plan
func (s *Server) handleExportPlan(w http.ResponseWriter, r *http.Request) {
	plan, ok := s.getPlanByToken(w, r)
	if !ok {
		return
	}

	// Get admin token from header
	adminToken, ok := s.getAdminToken(w, r)
	if !ok {
		return
	}

	// Get export format from query params (default to JSON)
	format := r.URL.Query().Get("format")
	if format == "" {
		format = "json"
	}

	// Parse filter parameters from query string
	filter := s.parseExportFilters(r)

	// Track export duration
	start := time.Now()

	// Export plan using the export service
	data, contentType, filename, err := s.exportService.Export(plan.Token, adminToken, format, filter)

	// Record export duration and result
	duration := time.Since(start).Seconds()
	exportDuration.WithLabelValues(format).Observe(duration)

	if err != nil {
		// Track export failure
		exportRequestsTotal.WithLabelValues(format, "failure").Inc()

		// Categorize error type
		var errorType string
		switch e := err.(type) {
		case *export.Error:
			errorType = string(e.Type)
		default:
			errorType = "internal_error"
		}
		exportErrorsTotal.WithLabelValues(format, errorType).Inc()

		var appErr *AppError
		switch e := err.(type) {
		case *export.Error:
			appErr = NewAppError(string(e.Type), e.Message, e.StatusCode(), e)
		default:
			appErr = NewAppError(ErrInternalError, "Export failed", http.StatusInternalServerError, err)
		}
		s.RespondWithError(w, appErr)
		return
	}

	// Track successful export
	exportRequestsTotal.WithLabelValues(format, "success").Inc()

	// Set headers for file download
	w.Header().Set("Content-Type", contentType)
	w.Header().Set("Content-Disposition", fmt.Sprintf("attachment; filename=%q", filename))

	// Write the data
	if _, err := w.Write(data); err != nil {
		s.logger.Error("failed to write export data", "error", err)
	}
}

// handlePersonalPlan returns the data of one person for the personal plan PDF
func (s *Server) handlePersonalPlan(w http.ResponseWriter, r *http.Request) {
	plan, ok := s.getPlanByToken(w, r)
	if !ok {
		return
	}
	name, result := validation.ValidateParticipantName(r.URL.Query().Get("name"))
	if result.HasErrors() {
		s.respondValidationError(w, result)
		return
	}
	data, err := s.exportService.ExportPersonal(plan, name)
	if err != nil {
		var e *export.Error
		if errors.As(err, &e) {
			s.RespondWithError(w, NewAppError(string(e.Type), e.Message, e.StatusCode(), e))
		} else {
			s.RespondWithError(w, NewAppError(ErrInternalError, "Failed to load personal plan", http.StatusInternalServerError, err))
		}
		return
	}
	s.respondJSON(w, data)
}

// parseExportFilters parses export filter parameters from the request
func (s *Server) parseExportFilters(r *http.Request) *export.ExportFilter {
	query := r.URL.Query()

	filter := &export.ExportFilter{
		Days:        splitAndTrim(query.Get("day"), ","),
		Statuses:    splitAndTrim(query.Get("status"), ","),
		SearchQuery: query.Get("search"),
		TypeIDs:     []int64{},
	}

	// Parse type IDs (comma-separated list)
	if typeIDsStr := query.Get("type_ids"); typeIDsStr != "" {
		typeIDsParts := splitAndTrim(typeIDsStr, ",")
		for _, idStr := range typeIDsParts {
			if id, err := strconv.ParseInt(idStr, 10, 64); err == nil {
				filter.TypeIDs = append(filter.TypeIDs, id)
			}
		}
	}

	return filter
}

// splitAndTrim splits a string by separator and trims whitespace
func splitAndTrim(s, sep string) []string {
	parts := strings.Split(s, sep)
	result := make([]string, 0, len(parts))
	for _, part := range parts {
		trimmed := strings.TrimSpace(part)
		if trimmed != "" {
			result = append(result, trimmed)
		}
	}
	return result
}

// handleDeleteShiftPlan handles the deletion of a shift plan
func (s *Server) handleDeleteShiftPlan(w http.ResponseWriter, r *http.Request) {
	plan, ok := s.getPlanByToken(w, r)
	if !ok {
		return
	}

	// Get admin token from header
	adminToken, ok := s.getAdminToken(w, r)
	if !ok {
		return
	}

	// Delete the plan (handles auth internally)
	if err := s.db.DeleteShiftPlan(plan.Token, adminToken); err != nil {
		var status int
		var errType string
		var message string

		switch {
		case errors.Is(err, db.ErrNotFound):
			status = http.StatusNotFound
			errType = ErrResourceNotFound
			message = "Shift plan not found"
		case errors.Is(err, db.ErrInvalidPassword):
			status = http.StatusUnauthorized
			errType = ErrInvalidPassword
			message = "Invalid password"
		default:
			status = http.StatusInternalServerError
			errType = ErrDatabaseError
			message = "Failed to delete shift plan"
		}

		s.RespondWithError(w, NewAppError(
			errType,
			message,
			status,
			err,
		))
		return
	}

	s.notifyPlanChanged(plan.ID, scopeDeleted)

	// Track metrics
	shiftPlansDeletedTotal.Inc()

	s.respondNoContent(w)
}
