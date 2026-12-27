package model

import "encoding/json"

// RequiredMissing is what a shift request holds if "required" was left out. It is not a
// valid value, so that a forgotten field never creates a placeholder (required = 0).
const RequiredMissing = -2

// =============================================================================
// Shift Request DTOs
// =============================================================================

// ShiftCreateRequest represents a single shift to create
type ShiftCreateRequest struct {
	// ID of the shift type this shift belongs to
	TypeID int64 `json:"type_id" validate:"required,min=1"`
	// Start time of the shift as local time of the plan without offset (YYYY-MM-DDTHH:MM[:SS])
	StartTime DateTime `json:"start_time" validate:"required"`
	// Duration of the shift in minutes
	Duration int `json:"duration" validate:"required,min=1"`
	// Number of required participants (-1 for unlimited, 0 for a placeholder without sign-ups)
	Required int `json:"required" validate:"required,min=-1"`
	// Optional comment in German (supports Markdown)
	CommentDE string `json:"comment_de"`
	// Optional comment in English (supports Markdown)
	CommentEN string `json:"comment_en"`
	// Optional link (http/https URL) shown as a button, with an optional label per language
	LinkURL     string `json:"link_url"`
	LinkLabelDE string `json:"link_label_de"`
	LinkLabelEN string `json:"link_label_en"`
	// Overrides of the shift type's coordination settings (null/omitted = as the type)
	LoadFactor *float64 `json:"load_factor,omitempty"`
	Popularity *string  `json:"popularity,omitempty"`
	ExpNeeds   ExpNeeds `json:"exp_needs"`
}

// ShiftUpdateRequest represents the fields that can be updated on a shift
type ShiftUpdateRequest struct {
	// ID of the shift type this shift belongs to
	TypeID int64 `json:"type_id" validate:"required,min=1"`
	// Start time of the shift as local time of the plan without offset (YYYY-MM-DDTHH:MM[:SS])
	StartTime DateTime `json:"start_time" validate:"required"`
	// Duration of the shift in minutes
	Duration int `json:"duration" validate:"required,min=1"`
	// Number of required participants (-1 for unlimited, 0 for a placeholder without sign-ups)
	Required int `json:"required" validate:"required,min=-1"`
	// Optional comment in German (supports Markdown)
	CommentDE string `json:"comment_de"`
	// Optional comment in English (supports Markdown)
	CommentEN string `json:"comment_en"`
	// Optional link (http/https URL) shown as a button, with an optional label per language
	LinkURL     string `json:"link_url"`
	LinkLabelDE string `json:"link_label_de"`
	LinkLabelEN string `json:"link_label_en"`
	// Overrides of the shift type's coordination settings (null/omitted = as the type)
	LoadFactor *float64 `json:"load_factor,omitempty"`
	Popularity *string  `json:"popularity,omitempty"`
	ExpNeeds   ExpNeeds `json:"exp_needs"`
}

// UnmarshalJSON marks a left out "required" as RequiredMissing.
func (s *ShiftCreateRequest) UnmarshalJSON(data []byte) error {
	type plain ShiftCreateRequest
	v := plain{Required: RequiredMissing}
	if err := json.Unmarshal(data, &v); err != nil {
		return err
	}
	*s = ShiftCreateRequest(v)
	return nil
}

// UnmarshalJSON marks a left out "required" as RequiredMissing.
func (s *ShiftUpdateRequest) UnmarshalJSON(data []byte) error {
	type plain ShiftUpdateRequest
	v := plain{Required: RequiredMissing}
	if err := json.Unmarshal(data, &v); err != nil {
		return err
	}
	*s = ShiftUpdateRequest(v)
	return nil
}

// =============================================================================
// Batch Shift Request DTOs
// =============================================================================

// BatchShiftCreateRequest represents a batch create request for shifts
type BatchShiftCreateRequest struct {
	// Array of shifts to create (max 100 items)
	Shifts []ShiftCreateRequest `json:"shifts" validate:"required,min=1,max=100,dive"`
}

// BatchShiftUpdateItem represents a single shift update in a batch operation
type BatchShiftUpdateItem struct {
	// ID of the shift to update
	ID int64 `json:"id" validate:"required,min=1"`
	// ID of the shift type this shift belongs to (optional, only set if you want to change it)
	TypeID *int64 `json:"type_id,omitempty"`
	// Start time of the shift as local time of the plan without offset (optional, only set if you want to change it)
	StartTime *DateTime `json:"start_time,omitempty"`
	// Duration of the shift in minutes (optional, only set if you want to change it)
	Duration *int `json:"duration,omitempty"`
	// Number of required participants, -1 for unlimited (optional, only set if you want to change it)
	Required *int `json:"required,omitempty"`
	// Optional comment in German (supports Markdown). Use null to clear existing comment.
	CommentDE *string `json:"comment_de,omitempty"`
	// Optional comment in English (supports Markdown). Use null to clear existing comment.
	CommentEN *string `json:"comment_en,omitempty"`
	// Optional link and its labels (optional, only set if you want to change them; "" clears)
	LinkURL     *string `json:"link_url,omitempty"`
	LinkLabelDE *string `json:"link_label_de,omitempty"`
	LinkLabelEN *string `json:"link_label_en,omitempty"`
}

// BatchShiftUpdateRequest represents a batch update request for shifts
type BatchShiftUpdateRequest struct {
	// Array of shift updates (max 100 items)
	Shifts []BatchShiftUpdateItem `json:"shifts" validate:"required,min=1,max=100,dive"`
}

// BatchShiftDeleteRequest represents a batch delete request for shifts
type BatchShiftDeleteRequest struct {
	// Array of shift IDs to delete (max 100 items)
	ShiftIDs []int64 `json:"shift_ids" validate:"required,min=1,max=100"`
}

// =============================================================================
// Shift Response DTOs
// =============================================================================

// ShiftResponse represents a shift in API responses
type ShiftResponse struct {
	// Unique identifier of the shift
	ID int64 `json:"id"`
	// ID of the shift type this shift belongs to
	TypeID int64 `json:"type_id"`
	// Start time of the shift as local time of the plan (no offset)
	StartTime DateTime `json:"start_time"`
	// Duration of the shift in minutes
	Duration int `json:"duration"`
	// Number of required participants (-1 for unlimited)
	Required int `json:"required"`
	// Comment in German (raw Markdown)
	CommentDE string `json:"comment_de"`
	// Comment in English (raw Markdown)
	CommentEN string `json:"comment_en"`
	// Rendered HTML of German comment (only present if comment_de is set)
	CommentDEHTML *string `json:"comment_de_html,omitempty"`
	// Rendered HTML of English comment (only present if comment_en is set)
	CommentENHTML *string `json:"comment_en_html,omitempty"`
	// Optional link (http/https URL) and its button labels ("" = none / default text)
	LinkURL     string `json:"link_url"`
	LinkLabelDE string `json:"link_label_de"`
	LinkLabelEN string `json:"link_label_en"`
	// Whether the shift is locked for participant changes
	IsLocked bool `json:"is_locked"`
	// Overrides of the shift type's coordination settings (null/omitted = as the type)
	LoadFactor *float64 `json:"load_factor,omitempty"`
	Popularity *string  `json:"popularity,omitempty"`
	ExpNeeds   ExpNeeds `json:"exp_needs"`
	// List of participants (only present when requested)
	Participants []ParticipantResponse `json:"participants,omitempty"`
}

// =============================================================================
// Batch Response DTOs
// =============================================================================

// BatchCreateResponse holds the results of a batch shift create operation
type BatchCreateResponse struct {
	// Array of successfully created shifts
	Created []ShiftResponse `json:"created"`
	// Array of items that failed to create (only present if there were failures)
	Failed []BatchItemError `json:"failed,omitempty"`
}

// BatchUpdateResponse holds the results of a batch shift update operation
type BatchUpdateResponse struct {
	// Array of IDs of successfully updated shifts
	Updated []int64 `json:"updated"`
	// Array of items that failed to update (only present if there were failures)
	Failed []BatchItemError `json:"failed,omitempty"`
}

// BatchDeleteResponse holds the results of a batch shift delete operation
type BatchDeleteResponse struct {
	// Array of IDs of successfully deleted shifts
	Deleted []int64 `json:"deleted"`
	// Array of items that failed to delete (only present if there were failures)
	Failed []BatchItemError `json:"failed,omitempty"`
}
