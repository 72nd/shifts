package model

import "time"

// =============================================================================
// Shift Plan Request DTOs
// =============================================================================

// CreateShiftPlanRequest represents the data needed to create a new shift plan
// @Description Request body for creating a new shift plan
type CreateShiftPlanRequest struct {
	// Title in German (required if multilingual)
	TitleDE *string `json:"title_de" example:"Sommerfest 2024"`
	// Title in English
	TitleEN string `json:"title_en" example:"Summer Festival 2024" validate:"required,max=150"`
	// Description in German (supports Markdown)
	DescriptionDE *string `json:"description_de" example:"Beschreibung des Events"`
	// Description in English (supports Markdown)
	DescriptionEN string `json:"description_en" example:"Event description"`
	// Start date of the plan (YYYY-MM-DD)
	StartDate Date `json:"start_date" swaggertype:"string" example:"2024-12-20" validate:"required"`
	// End date of the plan (YYYY-MM-DD, inclusive)
	EndDate Date `json:"end_date" swaggertype:"string" example:"2024-12-22" validate:"required"`
	// Whether the plan supports multiple languages
	IsMultilingual bool `json:"is_multilingual" example:"true"`
	// Time when a new day starts (HH:MM format, e.g., "06:00" for 6 AM)
	DayBoundaryTime string `json:"day_boundary_time" example:"00:00"`
	// Whether participants can see each other's names
	CollaborativeMode bool `json:"collaborative_mode" example:"false"`
	// IANA time zone of the event (optional, empty = instance default). Cannot be changed later.
	TimeZone string `json:"time_zone" example:"Europe/Berlin"`
} // @name CreateShiftPlanRequest

// ShiftPlanUpdateRequest represents the fields that can be updated on a shift plan
// @Description Request body for updating a shift plan
type ShiftPlanUpdateRequest struct {
	// Title in German (required if multilingual)
	TitleDE *string `json:"title_de" example:"Sommerfest 2024"`
	// Title in English
	TitleEN string `json:"title_en" example:"Summer Festival 2024" validate:"required,max=150"`
	// Description in German (supports Markdown)
	DescriptionDE *string `json:"description_de" example:"Beschreibung des Events"`
	// Description in English (supports Markdown)
	DescriptionEN string `json:"description_en" example:"Event description"`
	// Start date of the plan (YYYY-MM-DD)
	StartDate Date `json:"start_date" swaggertype:"string" example:"2024-12-20" validate:"required"`
	// End date of the plan (YYYY-MM-DD, inclusive)
	EndDate Date `json:"end_date" swaggertype:"string" example:"2024-12-22" validate:"required"`
	// Whether the plan supports multiple languages
	IsMultilingual bool `json:"is_multilingual" example:"true"`
	// Time when a new day starts (HH:MM format, e.g., "06:00" for 6 AM)
	DayBoundaryTime string `json:"day_boundary_time" example:"00:00"`
	// Whether participants can see each other's names
	CollaborativeMode bool `json:"collaborative_mode" example:"false"`
	// Coordination settings. attendance_mode empty = leave all of these unchanged.
	ExperienceFieldID *int64 `json:"experience_field_id" example:"1"`
	// off, participant or admin
	AttendanceMode string `json:"attendance_mode" example:"off" enums:"off,participant,admin"`
	// Default target minutes per person (0-100000, null = none)
	DefaultTargetMinutes *int `json:"default_target_minutes" example:"720"`
	// Minimum break between shifts in minutes (0-1440, null = default)
	MinRestMinutes *int `json:"min_rest_minutes" example:"60"`
	// Maximum minutes per logical day (0-1440, null = default)
	MaxDayMinutes *int `json:"max_day_minutes" example:"480"`
	// Whether participants can see declined sign-ups
	ShowDeclined bool `json:"show_declined" example:"false"`
	// Coordination switch (omitted or null = unchanged)
	CoordinationEnabled *bool `json:"coordination_enabled,omitempty" example:"false"`
	// Show the event day number next to dates in the plan views (omitted or null = unchanged)
	ShowEventDay *bool `json:"show_event_day,omitempty" example:"false"`
} // @name ShiftPlanUpdateRequest

// ShiftTypeOrderRequest represents a request to update shift type order
// @Description Request body for updating the display order of shift types
type ShiftTypeOrderRequest struct {
	// Array of type IDs in the desired display order
	TypeIDs []int64 `json:"type_ids" validate:"required"`
} // @name ShiftTypeOrderRequest

// =============================================================================
// Shift Plan Response DTOs
// =============================================================================

// ShiftPlanResponse represents a shift plan in API responses
// @Description Shift plan data returned in API responses
type ShiftPlanResponse struct {
	// Unique identifier of the shift plan
	ID int64 `json:"id" example:"42"`
	// Public token for accessing the plan
	Token string `json:"token" example:"abc123def456"`
	// Start date of the plan (YYYY-MM-DD)
	StartDate Date `json:"start_date" swaggertype:"string" example:"2024-12-20"`
	// End date of the plan (YYYY-MM-DD, inclusive)
	EndDate Date `json:"end_date" swaggertype:"string" example:"2024-12-22"`
	// Timestamp when the plan was created
	CreatedAt time.Time `json:"created_at" example:"2024-12-01T10:00:00Z"`
	// Whether the plan supports multiple languages
	IsMultilingual bool `json:"is_multilingual" example:"true"`
	// Title in German
	TitleDE *string `json:"title_de" example:"Sommerfest 2024"`
	// Title in English
	TitleEN string `json:"title_en" example:"Summer Festival 2024"`
	// Description in German (raw Markdown)
	DescriptionDE *string `json:"description_de" example:"Beschreibung des Events"`
	// Description in English (raw Markdown)
	DescriptionEN string `json:"description_en" example:"Event description"`
	// Rendered HTML of German description (only present if description_de is set)
	DescriptionDEHTML *string `json:"description_de_html,omitempty"`
	// Rendered HTML of English description (only present if description_en is set)
	DescriptionENHTML *string `json:"description_en_html,omitempty"`
	// Time when a new day starts (HH:MM format)
	DayBoundaryTime string `json:"day_boundary_time" example:"00:00"`
	// Whether participants can see each other's names
	CollaborativeMode bool `json:"collaborative_mode" example:"false"`
	// IANA time zone of the event
	TimeZone string `json:"time_zone" example:"Europe/Berlin"`
	// Coordination settings
	ExperienceFieldID *int64 `json:"experience_field_id" example:"1"`
	// off, participant or admin
	AttendanceMode string `json:"attendance_mode" example:"off" enums:"off,participant,admin"`
	// Default target minutes per person (0-100000, null = none)
	DefaultTargetMinutes *int `json:"default_target_minutes" example:"720"`
	// Minimum break between shifts in minutes (0-1440, null = default)
	MinRestMinutes *int `json:"min_rest_minutes" example:"60"`
	// Maximum minutes per logical day (0-1440, null = default)
	MaxDayMinutes *int `json:"max_day_minutes" example:"480"`
	// Whether participants can see declined sign-ups
	ShowDeclined bool `json:"show_declined" example:"false"`
	// Whether the coordination tools are switched on for this plan
	CoordinationEnabled bool `json:"coordination_enabled" example:"false"`
	// Whether the plan views show the event day number next to dates
	ShowEventDay bool `json:"show_event_day" example:"false"`
	// Person fields of the plan (definitions only, no values)
	Fields []PlanFieldResponse `json:"fields"`
} // @name ShiftPlanResponse

// CreateShiftPlanResponse represents the response after creating a shift plan
// @Description Response body for successful shift plan creation
type CreateShiftPlanResponse struct {
	// Public token for accessing the plan
	Token string `json:"token" example:"abc123def456"`
	// URL path to access the plan
	URL string `json:"url" example:"/plans/abc123def456"`
	// Admin password for managing the plan (only returned on creation)
	Password string `json:"password" example:"secretpassword123"`
} // @name CreateShiftPlanResponse
