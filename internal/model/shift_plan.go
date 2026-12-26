package model

import "time"

// =============================================================================
// Shift Plan Request DTOs
// =============================================================================

// CreateShiftPlanRequest represents the data needed to create a new shift plan
type CreateShiftPlanRequest struct {
	// Title in German (required if multilingual)
	TitleDE *string `json:"title_de"`
	// Title in English
	TitleEN string `json:"title_en" validate:"required,max=150"`
	// Description in German (supports Markdown)
	DescriptionDE *string `json:"description_de"`
	// Description in English (supports Markdown)
	DescriptionEN string `json:"description_en"`
	// Start date of the plan (YYYY-MM-DD)
	StartDate Date `json:"start_date" validate:"required"`
	// End date of the plan (YYYY-MM-DD, inclusive)
	EndDate Date `json:"end_date" validate:"required"`
	// Whether the plan supports multiple languages
	IsMultilingual bool `json:"is_multilingual"`
	// Time when a new day starts (HH:MM format, e.g., "06:00" for 6 AM)
	DayBoundaryTime string `json:"day_boundary_time"`
	// Whether participants can see each other's names
	CollaborativeMode bool `json:"collaborative_mode"`
	// IANA time zone of the event (optional, empty = instance default). Cannot be changed later.
	TimeZone string `json:"time_zone"`
	// Event links (optional, at most 8)
	Links []PlanLink `json:"links"`
}

// PlanLink is an event link of a plan, shown with its label only.
type PlanLink struct {
	// German label (required in multilingual plans, "" otherwise)
	LabelDE string `json:"label_de"`
	// English label (always required, the label of single-language plans)
	LabelEN string `json:"label_en"`
	// Absolute http, https, mailto or tel URL
	URL string `json:"url"`
}

// ShiftPlanUpdateRequest represents the fields that can be updated on a shift plan
type ShiftPlanUpdateRequest struct {
	// Title in German (required if multilingual)
	TitleDE *string `json:"title_de"`
	// Title in English
	TitleEN string `json:"title_en" validate:"required,max=150"`
	// Description in German (supports Markdown)
	DescriptionDE *string `json:"description_de"`
	// Description in English (supports Markdown)
	DescriptionEN string `json:"description_en"`
	// Start date of the plan (YYYY-MM-DD)
	StartDate Date `json:"start_date" validate:"required"`
	// End date of the plan (YYYY-MM-DD, inclusive)
	EndDate Date `json:"end_date" validate:"required"`
	// Whether the plan supports multiple languages
	IsMultilingual bool `json:"is_multilingual"`
	// Time when a new day starts (HH:MM format, e.g., "06:00" for 6 AM)
	DayBoundaryTime string `json:"day_boundary_time"`
	// Whether participants can see each other's names
	CollaborativeMode bool `json:"collaborative_mode"`
	// Coordination settings. attendance_mode empty = leave all of these unchanged.
	ExperienceFieldID *int64 `json:"experience_field_id"`
	// off, participant or admin
	AttendanceMode string `json:"attendance_mode"`
	// Default target minutes per person (0-100000, null = none)
	DefaultTargetMinutes *int `json:"default_target_minutes"`
	// Minimum break between shifts in minutes (0-1440, null = default)
	MinRestMinutes *int `json:"min_rest_minutes"`
	// Maximum minutes per logical day (0-1440, null = default)
	MaxDayMinutes *int `json:"max_day_minutes"`
	// Whether participants can see declined sign-ups
	ShowDeclined bool `json:"show_declined"`
	// Coordination switch (omitted or null = unchanged)
	CoordinationEnabled *bool `json:"coordination_enabled,omitempty"`
	// Show the event day number next to dates in the plan views (omitted or null = unchanged)
	ShowEventDay *bool `json:"show_event_day,omitempty"`
	// Show short handovers one after the other in timetable and timeline (omitted or null = unchanged)
	ShowHandovers *bool `json:"show_handovers,omitempty"`
	// Event links (omitted or null = unchanged, [] = remove all)
	Links *[]PlanLink `json:"links,omitempty"`
}

// ShiftTypeOrderRequest represents a request to update shift type order
type ShiftTypeOrderRequest struct {
	// Array of type IDs in the desired display order
	TypeIDs []int64 `json:"type_ids" validate:"required"`
}

// =============================================================================
// Shift Plan Response DTOs
// =============================================================================

// ShiftPlanResponse represents a shift plan in API responses
type ShiftPlanResponse struct {
	// Unique identifier of the shift plan
	ID int64 `json:"id"`
	// Public token for accessing the plan
	Token string `json:"token"`
	// Start date of the plan (YYYY-MM-DD)
	StartDate Date `json:"start_date"`
	// End date of the plan (YYYY-MM-DD, inclusive)
	EndDate Date `json:"end_date"`
	// Timestamp when the plan was created
	CreatedAt time.Time `json:"created_at"`
	// Whether the plan supports multiple languages
	IsMultilingual bool `json:"is_multilingual"`
	// Title in German
	TitleDE *string `json:"title_de"`
	// Title in English
	TitleEN string `json:"title_en"`
	// Description in German (raw Markdown)
	DescriptionDE *string `json:"description_de"`
	// Description in English (raw Markdown)
	DescriptionEN string `json:"description_en"`
	// Rendered HTML of German description (only present if description_de is set)
	DescriptionDEHTML *string `json:"description_de_html,omitempty"`
	// Rendered HTML of English description (only present if description_en is set)
	DescriptionENHTML *string `json:"description_en_html,omitempty"`
	// Time when a new day starts (HH:MM format)
	DayBoundaryTime string `json:"day_boundary_time"`
	// Whether participants can see each other's names
	CollaborativeMode bool `json:"collaborative_mode"`
	// IANA time zone of the event
	TimeZone string `json:"time_zone"`
	// Coordination settings
	ExperienceFieldID *int64 `json:"experience_field_id"`
	// off, participant or admin
	AttendanceMode string `json:"attendance_mode"`
	// Default target minutes per person (0-100000, null = none)
	DefaultTargetMinutes *int `json:"default_target_minutes"`
	// Minimum break between shifts in minutes (0-1440, null = default)
	MinRestMinutes *int `json:"min_rest_minutes"`
	// Maximum minutes per logical day (0-1440, null = default)
	MaxDayMinutes *int `json:"max_day_minutes"`
	// Whether participants can see declined sign-ups
	ShowDeclined bool `json:"show_declined"`
	// Whether the coordination tools are switched on for this plan
	CoordinationEnabled bool `json:"coordination_enabled"`
	// Whether the plan views show the event day number next to dates
	ShowEventDay bool `json:"show_event_day"`
	// Whether timetable and timeline show short handovers one after the other
	ShowHandovers bool `json:"show_handovers"`
	// Person fields of the plan (definitions only, no values)
	Fields []PlanFieldResponse `json:"fields"`
	// Event links in display order (always an array)
	Links []PlanLink `json:"links"`
}

// CreateShiftPlanResponse represents the response after creating a shift plan
type CreateShiftPlanResponse struct {
	// Public token for accessing the plan
	Token string `json:"token"`
	// URL path to access the plan
	URL string `json:"url"`
	// Admin password for managing the plan (only returned on creation)
	Password string `json:"password"`
}
