package model

// =============================================================================
// Stats Response DTOs
// =============================================================================

// StatsResponse represents all statistics for a shift plan in API responses
type StatsResponse struct {
	// Overview statistics for the entire plan
	Overview StatsOverviewResponse `json:"overview"`
	// Statistics per helper/participant
	HelperStats []HelperStatsResponse `json:"helper_stats"`
	// Statistics per shift type
	TypeStats []TypeStatsResponse `json:"type_stats"`
	// Statistics per day
	DailyStats []DailyStatsResponse `json:"daily_stats"`
}

// StatsOverviewResponse contains overview statistics
type StatsOverviewResponse struct {
	// Total number of shifts in the plan
	TotalShifts int `json:"total_shifts"`
	// Number of shifts that still have open positions
	OpenShifts int `json:"open_shifts"`
	// Total number of required participants across all shifts
	TotalRequired int `json:"total_required"`
	// Total number of filled positions
	TotalFilled int `json:"total_filled"`
	// Total hours of all shifts (required positions * duration)
	TotalHours float64 `json:"total_hours"`
	// Total filled hours (filled positions * duration)
	FilledHours float64 `json:"filled_hours"`
	// Hours in past shifts
	PastHours float64 `json:"past_hours"`
	// Hours in future shifts
	FutureHours float64 `json:"future_hours"`
	// Number of unique helpers/participants
	UniqueHelpers int `json:"unique_helpers"`
	// Average hours per helper
	AvgHoursPerHelper float64 `json:"avg_hours_per_helper"`
}

// HelperStatsResponse contains statistics for a single helper
type HelperStatsResponse struct {
	// Name of the helper
	Name string `json:"name"`
	// Total number of shifts this helper is assigned to
	TotalShifts int `json:"total_shifts"`
	// Total hours for this helper
	TotalHours float64 `json:"total_hours"`
	// Hours in past shifts
	PastHours float64 `json:"past_hours"`
	// Hours in future shifts
	FutureHours float64 `json:"future_hours"`
	// Detailed breakdown of shifts for this helper
	ShiftDetails []ShiftDetailResponse `json:"shift_details"`
}

// ShiftDetailResponse contains details about a single shift in helper stats
type ShiftDetailResponse struct {
	// Date of the shift
	Date Date `json:"date"`
	// ID of the shift type
	TypeID int64 `json:"type_id"`
	// Name of the shift type
	TypeName string `json:"type_name"`
	// Duration in hours
	Duration float64 `json:"duration"`
	// Status of the shift (past, current, future)
	Status string `json:"status"`
}

// TypeStatsResponse contains statistics for a shift type
type TypeStatsResponse struct {
	// Unique identifier of the shift type
	ID int64 `json:"id"`
	// Title in German
	TitleDE string `json:"title_de"`
	// Title in English
	TitleEN string `json:"title_en"`
	// Total number of shifts of this type
	TotalShifts int `json:"total_shifts"`
	// Total required participants for this type
	TotalRequired int `json:"total_required"`
	// Total filled positions for this type
	TotalFilled int `json:"total_filled"`
	// Total hours for this type (required * duration)
	TotalHours float64 `json:"total_hours"`
	// Filled hours for this type
	FilledHours float64 `json:"filled_hours"`
	// Number of open positions
	OpenPositions int `json:"open_positions"`
	// Percentage filled
	PercentFilled int `json:"percent_filled"`
}

// DailyStatsResponse contains statistics for a single day
type DailyStatsResponse struct {
	// Date
	Date Date `json:"date"`
	// Total number of shifts on this day
	TotalShifts int `json:"total_shifts"`
	// Total required participants for this day
	TotalRequired int `json:"total_required"`
	// Total filled positions for this day
	TotalFilled int `json:"total_filled"`
	// Total hours for this day
	TotalHours float64 `json:"total_hours"`
	// Filled hours for this day
	FilledHours float64 `json:"filled_hours"`
	// Number of open positions
	OpenPositions int `json:"open_positions"`
	// Percentage filled
	PercentFilled int `json:"percent_filled"`
}
