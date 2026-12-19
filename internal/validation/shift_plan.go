package validation

import (
	"time"

	"github.com/72nd/shifts/internal/db"
	"github.com/72nd/shifts/internal/model"
)

// ValidateCreateShiftPlanRequest validates a CreateShiftPlanRequest for creation.
// It sanitizes text fields in place and returns validation errors.
func ValidateCreateShiftPlanRequest(p *model.CreateShiftPlanRequest) *Result {
	r := NewResult()

	// English title is always required
	p.TitleEN = ValidateRequiredMaxLength(p.TitleEN, "title_en", "English title", MaxTitleLength, r)

	// German title is required only for multilingual plans
	if p.IsMultilingual && p.TitleDE != nil {
		*p.TitleDE = ValidateRequiredMaxLength(*p.TitleDE, "title_de", "German title", MaxTitleLength, r)
	} else if p.IsMultilingual && p.TitleDE == nil {
		r.AddRequired("title_de", "German title")
	}
	// Single-language plans: the German title is optional but still sanitised and length-checked
	if !p.IsMultilingual && p.TitleDE != nil {
		*p.TitleDE = ValidateMaxLength(*p.TitleDE, "title_de", "German title", MaxTitleLength, r)
	}

	// Descriptions are optional, just sanitize them
	p.DescriptionEN = ValidateMaxLength(p.DescriptionEN, "description_en", "English description", MaxDescriptionLength, r)
	if p.DescriptionDE != nil && *p.DescriptionDE != "" {
		*p.DescriptionDE = ValidateMaxLength(*p.DescriptionDE, "description_de", "German description", MaxDescriptionLength, r)
	}

	// Dates validation
	if p.StartDate.IsZero() {
		r.AddRequired("start_date", "Start date")
	}
	if p.EndDate.IsZero() {
		r.AddRequired("end_date", "End date")
	}
	if !p.StartDate.IsZero() && !p.EndDate.IsZero() && p.EndDate.Before(p.StartDate.Time) {
		r.AddInvalid("end_date", "End date must not be before start date")
	}
	validateDayBoundary(&p.DayBoundaryTime, r)

	if p.TimeZone != "" {
		if _, err := time.LoadLocation(p.TimeZone); err != nil || p.TimeZone == "Local" {
			r.AddInvalid("time_zone", "Time zone must be an IANA name like Europe/Berlin")
		}
	}
	validatePlanLinks(p.Links, p.IsMultilingual, r)

	return r
}

// ValidateNewShiftPlan validates a NewShiftPlan struct for creation (legacy).
// Deprecated: Use ValidateCreateShiftPlanRequest instead.
func ValidateNewShiftPlan(p *db.NewShiftPlan) *Result {
	r := NewResult()

	// English title is always required
	p.TitleEN = ValidateRequiredMaxLength(p.TitleEN, "title_en", "English title", MaxTitleLength, r)

	// German title is required only for multilingual plans
	if p.IsMultilingual && p.TitleDE != nil {
		*p.TitleDE = ValidateRequiredMaxLength(*p.TitleDE, "title_de", "German title", MaxTitleLength, r)
	} else if p.IsMultilingual && p.TitleDE == nil {
		r.AddRequired("title_de", "German title")
	}
	// Single-language plans: the German title is optional but still sanitised and length-checked
	if !p.IsMultilingual && p.TitleDE != nil {
		*p.TitleDE = ValidateMaxLength(*p.TitleDE, "title_de", "German title", MaxTitleLength, r)
	}

	// Descriptions are optional, just sanitize them
	p.DescriptionEN = ValidateMaxLength(p.DescriptionEN, "description_en", "English description", MaxDescriptionLength, r)
	if p.DescriptionDE != nil && *p.DescriptionDE != "" {
		*p.DescriptionDE = ValidateMaxLength(*p.DescriptionDE, "description_de", "German description", MaxDescriptionLength, r)
	}

	// Dates validation
	if p.StartDate.IsZero() {
		r.AddRequired("start_date", "Start date")
	}
	if p.EndDate.IsZero() {
		r.AddRequired("end_date", "End date")
	}
	if !p.StartDate.IsZero() && !p.EndDate.IsZero() && p.EndDate.Before(p.StartDate.Time) {
		r.AddInvalid("end_date", "End date must not be before start date")
	}
	validateDayBoundary(&p.DayBoundaryTime, r)

	return r
}

// ValidateShiftPlanUpdate validates a shift plan update request.
func ValidateShiftPlanUpdate(p *model.ShiftPlanUpdateRequest) *Result {
	r := NewResult()

	// English title is always required
	p.TitleEN = ValidateRequiredMaxLength(p.TitleEN, "title_en", "English title", MaxTitleLength, r)

	// German title is required only for multilingual plans
	if p.IsMultilingual && p.TitleDE != nil {
		*p.TitleDE = ValidateRequiredMaxLength(*p.TitleDE, "title_de", "German title", MaxTitleLength, r)
	} else if p.IsMultilingual && p.TitleDE == nil {
		r.AddRequired("title_de", "German title")
	}
	// Single-language plans: the German title is optional but still sanitised and length-checked
	if !p.IsMultilingual && p.TitleDE != nil {
		*p.TitleDE = ValidateMaxLength(*p.TitleDE, "title_de", "German title", MaxTitleLength, r)
	}

	// Descriptions are optional, just sanitize them
	p.DescriptionEN = ValidateMaxLength(p.DescriptionEN, "description_en", "English description", MaxDescriptionLength, r)
	if p.DescriptionDE != nil && *p.DescriptionDE != "" {
		*p.DescriptionDE = ValidateMaxLength(*p.DescriptionDE, "description_de", "German description", MaxDescriptionLength, r)
	}

	// Dates validation
	if p.StartDate.IsZero() {
		r.AddRequired("start_date", "Start date")
	}
	if p.EndDate.IsZero() {
		r.AddRequired("end_date", "End date")
	}
	if !p.StartDate.IsZero() && !p.EndDate.IsZero() && p.EndDate.Before(p.StartDate.Time) {
		r.AddInvalid("end_date", "End date must not be before start date")
	}
	validateDayBoundary(&p.DayBoundaryTime, r)
	if p.Links != nil {
		validatePlanLinks(*p.Links, p.IsMultilingual, r)
	}

	return r
}

// validateDayBoundary checks that the day boundary is "HH:MM" and replaces an
// empty value with "00:00" so that it gets stored.
func validateDayBoundary(boundary *string, r *Result) {
	if _, err := model.ParseBoundary(*boundary); err != nil {
		r.AddInvalid("day_boundary_time", "Day boundary time must be in the format HH:MM")
		return
	}
	if *boundary == "" {
		*boundary = "00:00"
	}
}
