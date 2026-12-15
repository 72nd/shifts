package model

// =============================================================================
// Shift Type Request DTOs
// =============================================================================

// CreateShiftTypeRequest represents the data needed to create a new shift type
type CreateShiftTypeRequest struct {
	// Title in German
	TitleDE string `json:"title_de" validate:"required,max=150"`
	// Title in English
	TitleEN string `json:"title_en" validate:"required,max=150"`
	// Description in German (supports Markdown)
	DescriptionDE string `json:"description_de"`
	// Description in English (supports Markdown)
	DescriptionEN string `json:"description_en"`
	// Location in German
	LocationDE string `json:"location_de"`
	// Location in English
	LocationEN string `json:"location_en"`
	// Optional password to restrict participation (if set, participants must provide this password)
	Password *string `json:"password,omitempty"`
	// Load factor of the shifts (0.1 to 5.0, default 1.0)
	LoadFactor *float64 `json:"load_factor,omitempty"`
	// Popularity: auto, popular, very_popular or normal
	Popularity *string `json:"popularity,omitempty"`
	// Number of people with at least exp_min_level needed per shift
	ExpMinCount *int `json:"exp_min_count,omitempty"`
	// Experience level (option ID of the experience field) required for exp_min_count people. Empty string clears.
	ExpMinLevel *string `json:"exp_min_level,omitempty"`
}

// ShiftTypeUpdateRequest represents the fields that can be updated on a shift type
type ShiftTypeUpdateRequest struct {
	// Title in German
	TitleDE string `json:"title_de" validate:"max=150"`
	// Title in English
	TitleEN string `json:"title_en" validate:"required,max=150"`
	// Description in German (supports Markdown)
	DescriptionDE string `json:"description_de"`
	// Description in English (supports Markdown)
	DescriptionEN string `json:"description_en"`
	// Location in German
	LocationDE string `json:"location_de"`
	// Location in English
	LocationEN string `json:"location_en"`
	// Load factor of the shifts (0.1 to 5.0, default 1.0)
	LoadFactor *float64 `json:"load_factor,omitempty"`
	// Popularity: auto, popular, very_popular or normal
	Popularity *string `json:"popularity,omitempty"`
	// Number of people with at least exp_min_level needed per shift
	ExpMinCount *int `json:"exp_min_count,omitempty"`
	// Experience level (option ID of the experience field) required for exp_min_count people. Empty string clears.
	ExpMinLevel *string `json:"exp_min_level,omitempty"`
	// Omitted coordination fields are left unchanged.
}

// =============================================================================
// Shift Type Response DTOs
// =============================================================================

// ShiftTypeResponse represents a shift type in API responses
type ShiftTypeResponse struct {
	// Unique identifier of the shift type
	ID int64 `json:"id"`
	// ID of the shift plan this type belongs to
	PlanID int64 `json:"plan_id"`
	// Display order of this type
	SortOrder int `json:"sort_order"`
	// Title in German
	TitleDE string `json:"title_de"`
	// Title in English
	TitleEN string `json:"title_en"`
	// Description in German (raw Markdown)
	DescriptionDE string `json:"description_de"`
	// Description in English (raw Markdown)
	DescriptionEN string `json:"description_en"`
	// Rendered HTML of German description (only present if description_de is set)
	DescriptionDEHTML *string `json:"description_de_html,omitempty"`
	// Rendered HTML of English description (only present if description_en is set)
	DescriptionENHTML *string `json:"description_en_html,omitempty"`
	// Location in German
	LocationDE string `json:"location_de"`
	// Location in English
	LocationEN string `json:"location_en"`
	// Load factor of the shifts (0.1 to 5.0, default 1.0)
	LoadFactor float64 `json:"load_factor"`
	// Popularity: auto, popular, very_popular or normal
	Popularity string `json:"popularity"`
	// Number of people with at least exp_min_level needed per shift
	ExpMinCount int `json:"exp_min_count"`
	// Experience level (option ID of the experience field)
	ExpMinLevel *string `json:"exp_min_level"`
	// Array of shifts belonging to this type (only present when requested)
	Shifts []ShiftResponse `json:"shifts,omitempty"`
}
