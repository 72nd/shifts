package web

import (
	"time"

	"github.com/72nd/shifts/internal/db"
	"github.com/72nd/shifts/internal/model"
)

// =============================================================================
// Shift Plan Mappers
// =============================================================================

// ShiftPlanToResponse converts a db.ShiftPlan to a model.ShiftPlanResponse
func ShiftPlanToResponse(plan *db.ShiftPlan) model.ShiftPlanResponse {
	return model.ShiftPlanResponse{
		ID:                plan.ID,
		Token:             plan.Token,
		StartDate:         plan.StartDate,
		EndDate:           plan.EndDate,
		CreatedAt:         plan.CreatedAt,
		IsMultilingual:    plan.IsMultilingual,
		TitleDE:           plan.TitleDE,
		TitleEN:           plan.TitleEN,
		DescriptionDE:     plan.DescriptionDE,
		DescriptionEN:     plan.DescriptionEN,
		DescriptionDEHTML: plan.DescriptionDEHTML,
		DescriptionENHTML: plan.DescriptionENHTML,
		DayBoundaryTime:   plan.DayBoundaryTime,
		CollaborativeMode: plan.CollaborativeMode,
		TimeZone:          plan.TimeZone,

		ExperienceFieldID:    plan.ExperienceFieldID,
		AttendanceMode:       plan.AttendanceMode,
		DefaultTargetMinutes: plan.DefaultTargetMin,
		MinRestMinutes:       plan.MinRestMinutes,
		MaxDayMinutes:        plan.MaxDayMinutes,
		ShowDeclined:         plan.ShowDeclined,
		CoordinationEnabled:  plan.CoordinationEnabled,
		ShowEventDay:         plan.ShowEventDay,
		Fields:               PlanFieldsToResponse(plan.Fields),
		Links:                planLinksToResponse(plan.Links),
	}
}

// planLinksToResponse converts db links (never nil in the response).
func planLinksToResponse(links []db.PlanLink) []model.PlanLink {
	out := make([]model.PlanLink, len(links))
	for i, l := range links {
		out[i] = model.PlanLink{LabelDE: l.LabelDE, LabelEN: l.LabelEN, URL: l.URL}
	}
	return out
}

// planLinksToDB converts request links; nil stays nil (unchanged on update).
func planLinksToDB(links *[]model.PlanLink) *[]db.PlanLink {
	if links == nil {
		return nil
	}
	out := make([]db.PlanLink, len(*links))
	for i, l := range *links {
		out[i] = db.PlanLink{LabelDE: l.LabelDE, LabelEN: l.LabelEN, URL: l.URL}
	}
	return &out
}

// PlanFieldToResponse converts a db.PlanField to a model.PlanFieldResponse
func PlanFieldToResponse(f *db.PlanField) model.PlanFieldResponse {
	options := make([]model.FieldOption, len(f.Options))
	for i, o := range f.Options {
		options[i] = model.FieldOption{ID: o.ID, DE: o.DE, EN: o.EN}
	}
	return model.PlanFieldResponse{
		ID:         f.ID,
		SortOrder:  f.SortOrder,
		LabelDE:    f.LabelDE,
		LabelEN:    f.LabelEN,
		Kind:       f.Kind,
		Options:    options,
		EditableBy: f.EditableBy,
		Required:   f.Required,

		VisibleToParticipants: f.VisibleToParticipants,
	}
}

// PlanFieldsToResponse converts a slice of db.PlanField (never nil in the response)
func PlanFieldsToResponse(fields []db.PlanField) []model.PlanFieldResponse {
	responses := make([]model.PlanFieldResponse, len(fields))
	for i := range fields {
		responses[i] = PlanFieldToResponse(&fields[i])
	}
	return responses
}

// PlanFieldRequestToNew converts a model.PlanFieldRequest to a db.NewPlanField
func PlanFieldRequestToNew(req *model.PlanFieldRequest) db.NewPlanField {
	options := make([]db.FieldOption, len(req.Options))
	for i, o := range req.Options {
		options[i] = db.FieldOption{ID: o.ID, DE: o.DE, EN: o.EN}
	}
	return db.NewPlanField{
		LabelDE:    req.LabelDE,
		LabelEN:    req.LabelEN,
		Kind:       req.Kind,
		Options:    options,
		EditableBy: req.EditableBy,
		Required:   req.Required,

		VisibleToParticipants: req.VisibleToParticipants,
	}
}

// PersonToResponse converts a db.PlanPerson to a model.PersonResponse
func PersonToResponse(p *db.PlanPerson) model.PersonResponse {
	return model.PersonResponse{
		Name:            p.DisplayName,
		AvailableFrom:   p.AvailableFrom,
		AvailableUntil:  p.AvailableUntil,
		TargetMinutes:   p.TargetMinutes,
		PrefersLongDays: p.PrefersLongDays,
		Values:          p.Values,
	}
}

// CreateShiftPlanRequestToNew converts a model.CreateShiftPlanRequest to a db.NewShiftPlan
func CreateShiftPlanRequestToNew(req *model.CreateShiftPlanRequest) db.NewShiftPlan {
	return db.NewShiftPlan{
		TitleDE:        req.TitleDE,
		TitleEN:        req.TitleEN,
		DescriptionDE:  req.DescriptionDE,
		DescriptionEN:  req.DescriptionEN,
		StartDate:      req.StartDate,
		EndDate:        req.EndDate,
		IsMultilingual: req.IsMultilingual,
		// Password is auto-generated in the database layer
		DayBoundaryTime:   req.DayBoundaryTime,
		CollaborativeMode: req.CollaborativeMode,
		TimeZone:          req.TimeZone,
		Links:             planLinksToDB(&req.Links),
	}
}

// UpdateShiftPlanRequestToNew converts a model.ShiftPlanUpdateRequest to a db.NewShiftPlan.
// An empty attendance_mode means the client does not know the coordination settings:
// they are left unchanged.
func UpdateShiftPlanRequestToNew(req *model.ShiftPlanUpdateRequest) db.NewShiftPlan {
	return db.NewShiftPlan{
		KeepCoordination:    req.AttendanceMode == "",
		ExperienceFieldID:   req.ExperienceFieldID,
		AttendanceMode:      req.AttendanceMode,
		DefaultTargetMin:    req.DefaultTargetMinutes,
		MinRestMinutes:      req.MinRestMinutes,
		MaxDayMinutes:       req.MaxDayMinutes,
		ShowDeclined:        req.ShowDeclined,
		CoordinationEnabled: req.CoordinationEnabled,
		ShowEventDay:        req.ShowEventDay,
		TitleDE:             req.TitleDE,
		TitleEN:             req.TitleEN,
		DescriptionDE:       req.DescriptionDE,
		DescriptionEN:       req.DescriptionEN,
		StartDate:           req.StartDate,
		EndDate:             req.EndDate,
		IsMultilingual:      req.IsMultilingual,
		DayBoundaryTime:     req.DayBoundaryTime,
		CollaborativeMode:   req.CollaborativeMode,
		Links:               planLinksToDB(req.Links),
		// Note: Password is not included in updates
	}
}

// =============================================================================
// Shift Type Mappers
// =============================================================================

// ShiftTypeToResponse converts a db.ShiftType to a model.ShiftTypeResponse
func ShiftTypeToResponse(shiftType *db.ShiftType) model.ShiftTypeResponse {
	response := model.ShiftTypeResponse{
		ID:                shiftType.ID,
		PlanID:            shiftType.PlanID,
		SortOrder:         shiftType.SortOrder,
		TitleDE:           shiftType.TitleDE,
		TitleEN:           shiftType.TitleEN,
		DescriptionDE:     shiftType.DescriptionDE,
		DescriptionEN:     shiftType.DescriptionEN,
		DescriptionDEHTML: shiftType.DescriptionDEHTML,
		DescriptionENHTML: shiftType.DescriptionENHTML,
		LocationDE:        shiftType.LocationDE,
		LocationEN:        shiftType.LocationEN,
		LoadFactor:        shiftType.LoadFactor,
		Popularity:        shiftType.Popularity,
		ExpMinCount:       shiftType.ExpMinCount,
		ExpMinLevel:       shiftType.ExpMinLevel,
	}

	// Convert nested shifts if present
	if len(shiftType.Shifts) > 0 {
		response.Shifts = ShiftsToResponse(shiftType.Shifts)
	}

	return response
}

// ShiftTypesToResponse converts a slice of db.ShiftType to a slice of model.ShiftTypeResponse
func ShiftTypesToResponse(shiftTypes []db.ShiftType) []model.ShiftTypeResponse {
	responses := make([]model.ShiftTypeResponse, len(shiftTypes))
	for i, shiftType := range shiftTypes {
		responses[i] = ShiftTypeToResponse(&shiftType)
	}
	return responses
}

// CreateShiftTypeRequestToNew converts a model.CreateShiftTypeRequest to a db.NewShiftType
func CreateShiftTypeRequestToNew(req *model.CreateShiftTypeRequest, planID int64) db.NewShiftType {
	st := db.NewShiftType{
		PlanID:        planID,
		TitleDE:       req.TitleDE,
		TitleEN:       req.TitleEN,
		DescriptionDE: req.DescriptionDE,
		DescriptionEN: req.DescriptionEN,
		LocationDE:    req.LocationDE,
		LocationEN:    req.LocationEN,
	}
	if req.LoadFactor != nil {
		st.LoadFactor = *req.LoadFactor
	}
	if req.Popularity != nil {
		st.Popularity = *req.Popularity
	}
	if req.ExpMinCount != nil {
		st.ExpMinCount = *req.ExpMinCount
	}
	if req.ExpMinLevel != nil && *req.ExpMinLevel != "" {
		st.ExpMinLevel = req.ExpMinLevel
	}
	return st
}

// =============================================================================
// Shift Mappers
// =============================================================================

// ShiftToResponse converts a db.Shift to a model.ShiftResponse
func ShiftToResponse(shift *db.Shift) model.ShiftResponse {
	response := model.ShiftResponse{
		ID:            shift.ID,
		TypeID:        shift.TypeID,
		StartTime:     shift.StartTime,
		Duration:      shift.Duration,
		Required:      shift.Required,
		CommentDE:     shift.CommentDE,
		CommentEN:     shift.CommentEN,
		CommentDEHTML: shift.CommentDEHTML,
		CommentENHTML: shift.CommentENHTML,
		LinkURL:       shift.LinkURL,
		LinkLabelDE:   shift.LinkLabelDE,
		LinkLabelEN:   shift.LinkLabelEN,
		IsLocked:      shift.IsLocked,
		LoadFactor:    shift.LoadFactor,
		Popularity:    shift.Popularity,
		ExpMinCount:   shift.ExpMinCount,
		ExpMinLevel:   shift.ExpMinLevel,
	}

	// Convert nested participants if present
	if len(shift.Participants) > 0 {
		response.Participants = ParticipantsToResponse(shift.Participants)
	}

	return response
}

// ShiftsToResponse converts a slice of db.Shift to a slice of model.ShiftResponse
func ShiftsToResponse(shifts []db.Shift) []model.ShiftResponse {
	responses := make([]model.ShiftResponse, len(shifts))
	for i, shift := range shifts {
		responses[i] = ShiftToResponse(&shift)
	}
	return responses
}

// =============================================================================
// Batch Shift Mappers
// =============================================================================

// BatchShiftCreateRequestToNewShifts converts a slice of model.ShiftCreateRequest to a slice of db.NewShift
func BatchShiftCreateRequestToNewShifts(items []model.ShiftCreateRequest) []db.NewShift {
	newShifts := make([]db.NewShift, len(items))
	for i, item := range items {
		newShifts[i] = db.NewShift{
			TypeID:    item.TypeID,
			StartTime: item.StartTime,
			Duration:  item.Duration,
			Required:  item.Required,
			CommentDE: item.CommentDE,
			CommentEN: item.CommentEN,

			LinkURL:     item.LinkURL,
			LinkLabelDE: item.LinkLabelDE,
			LinkLabelEN: item.LinkLabelEN,

			LoadFactor:  item.LoadFactor,
			Popularity:  item.Popularity,
			ExpMinCount: item.ExpMinCount,
			ExpMinLevel: emptyToNil(item.ExpMinLevel),
		}
	}
	return newShifts
}

// BatchShiftUpdateRequestToBatchUpdates converts a slice of model.BatchShiftUpdateItem to a slice of db.ShiftBatchUpdate
func BatchShiftUpdateRequestToBatchUpdates(items []model.BatchShiftUpdateItem) []db.ShiftBatchUpdate {
	updates := make([]db.ShiftBatchUpdate, len(items))
	for i, item := range items {
		updates[i] = db.ShiftBatchUpdate{
			ID:        item.ID,
			TypeID:    item.TypeID,
			StartTime: item.StartTime,
			Duration:  item.Duration,
			Required:  item.Required,
			CommentDE: item.CommentDE,
			CommentEN: item.CommentEN,

			LinkURL:     item.LinkURL,
			LinkLabelDE: item.LinkLabelDE,
			LinkLabelEN: item.LinkLabelEN,
		}
	}
	return updates
}

// BatchCreateResultToResponse converts a model.BatchResult[db.Shift] to a model.BatchCreateResponse
func BatchCreateResultToResponse(result *model.BatchResult[db.Shift]) model.BatchCreateResponse {
	response := model.BatchCreateResponse{
		Created: ShiftsToResponse(result.Success),
	}

	// Only include Failed array if there are failures
	if len(result.Failed) > 0 {
		response.Failed = result.Failed
	}

	return response
}

// BatchUpdateResultToResponse converts a model.BatchResult[int64] to a model.BatchUpdateResponse
func BatchUpdateResultToResponse(result *model.BatchResult[int64]) model.BatchUpdateResponse {
	response := model.BatchUpdateResponse{
		Updated: result.Success,
	}

	// Only include Failed array if there are failures
	if len(result.Failed) > 0 {
		response.Failed = result.Failed
	}

	return response
}

// BatchDeleteResultToResponse converts a model.BatchResult[int64] to a model.BatchDeleteResponse
func BatchDeleteResultToResponse(result *model.BatchResult[int64]) model.BatchDeleteResponse {
	response := model.BatchDeleteResponse{
		Deleted: result.Success,
	}

	// Only include Failed array if there are failures
	if len(result.Failed) > 0 {
		response.Failed = result.Failed
	}

	return response
}

// =============================================================================
// Participant Mappers
// =============================================================================

// ParticipantToResponse converts a db.Participant to a model.ParticipantResponse
func ParticipantToResponse(participant *db.Participant) model.ParticipantResponse {
	var changedAt *time.Time
	if participant.StatusChangedAt != nil {
		t := participant.StatusChangedAt.UTC()
		changedAt = &t
	}
	return model.ParticipantResponse{
		ID:        participant.ID,
		Name:      participant.Name,
		CreatedAt: participant.CreatedAt.UTC(),

		Status:          participant.Status,
		StatusChangedAt: changedAt,
		AddedByAdmin:    participant.AddedByAdmin,
	}
}

// ParticipantsToResponse converts a slice of db.Participant to a slice of model.ParticipantResponse
func ParticipantsToResponse(participants []db.Participant) []model.ParticipantResponse {
	responses := make([]model.ParticipantResponse, len(participants))
	for i, participant := range participants {
		responses[i] = ParticipantToResponse(&participant)
	}
	return responses
}

// =============================================================================
// Stats Mappers
// =============================================================================

// StatsToResponse converts a db.Stats to a model.StatsResponse
func StatsToResponse(stats *db.Stats) model.StatsResponse {
	return model.StatsResponse{
		Overview:    StatsOverviewToResponse(&stats.Overview),
		HelperStats: HelperStatsToResponse(stats.HelperStats),
		TypeStats:   TypeStatsToResponse(stats.TypeStats),
		DailyStats:  DailyStatsToResponse(stats.DailyStats),
	}
}

// StatsOverviewToResponse converts a db.StatsOverview to a model.StatsOverviewResponse
func StatsOverviewToResponse(overview *db.StatsOverview) model.StatsOverviewResponse {
	return model.StatsOverviewResponse{
		TotalShifts:       overview.TotalShifts,
		OpenShifts:        overview.OpenShifts,
		TotalRequired:     overview.TotalRequired,
		TotalFilled:       overview.TotalFilled,
		TotalHours:        overview.TotalHours,
		FilledHours:       overview.FilledHours,
		PastHours:         overview.PastHours,
		FutureHours:       overview.FutureHours,
		UniqueHelpers:     overview.UniqueHelpers,
		AvgHoursPerHelper: overview.AvgHoursPerHelper,
	}
}

// HelperStatsToResponse converts a slice of db.HelperStats to a slice of model.HelperStatsResponse
func HelperStatsToResponse(helperStats []db.HelperStats) []model.HelperStatsResponse {
	responses := make([]model.HelperStatsResponse, len(helperStats))
	for i, stats := range helperStats {
		responses[i] = model.HelperStatsResponse{
			Name:         stats.Name,
			TotalShifts:  stats.TotalShifts,
			TotalHours:   stats.TotalHours,
			PastHours:    stats.PastHours,
			FutureHours:  stats.FutureHours,
			ShiftDetails: ShiftDetailsToResponse(stats.ShiftDetails),
		}
	}
	return responses
}

// ShiftDetailsToResponse converts a slice of db.ShiftDetail to a slice of model.ShiftDetailResponse
func ShiftDetailsToResponse(shiftDetails []db.ShiftDetail) []model.ShiftDetailResponse {
	responses := make([]model.ShiftDetailResponse, len(shiftDetails))
	for i, detail := range shiftDetails {
		responses[i] = model.ShiftDetailResponse{
			Date:     detail.Date,
			TypeID:   detail.TypeID,
			TypeName: detail.TypeName,
			Duration: detail.Duration,
			Status:   detail.Status,
		}
	}
	return responses
}

// TypeStatsToResponse converts a slice of db.TypeStats to a slice of model.TypeStatsResponse
func TypeStatsToResponse(typeStats []db.TypeStats) []model.TypeStatsResponse {
	responses := make([]model.TypeStatsResponse, len(typeStats))
	for i, stats := range typeStats {
		responses[i] = model.TypeStatsResponse{
			ID:            stats.ID,
			TitleDE:       stats.TitleDE,
			TitleEN:       stats.TitleEN,
			TotalShifts:   stats.TotalShifts,
			TotalRequired: stats.TotalRequired,
			TotalFilled:   stats.TotalFilled,
			TotalHours:    stats.TotalHours,
			FilledHours:   stats.FilledHours,
			OpenPositions: stats.OpenPositions,
			PercentFilled: stats.PercentFilled,
		}
	}
	return responses
}

// DailyStatsToResponse converts a slice of db.DailyStats to a slice of model.DailyStatsResponse
func DailyStatsToResponse(dailyStats []db.DailyStats) []model.DailyStatsResponse {
	responses := make([]model.DailyStatsResponse, len(dailyStats))
	for i, stats := range dailyStats {
		responses[i] = model.DailyStatsResponse{
			Date:          stats.Date,
			TotalShifts:   stats.TotalShifts,
			TotalRequired: stats.TotalRequired,
			TotalFilled:   stats.TotalFilled,
			TotalHours:    stats.TotalHours,
			FilledHours:   stats.FilledHours,
			OpenPositions: stats.OpenPositions,
			PercentFilled: stats.PercentFilled,
		}
	}
	return responses
}
