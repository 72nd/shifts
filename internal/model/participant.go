package model

import "time"

// =============================================================================
// Participant Request DTOs
// =============================================================================

// AddParticipantRequest represents a request to add a participant to a shift
type AddParticipantRequest struct {
	// Name of the participant to add
	Name string `json:"name" validate:"required,min=1,max=100"`
	// Optional details about the person (attendance, person fields)
	Person *PersonInput `json:"person,omitempty"`
}

// =============================================================================
// Participant Response DTOs
// =============================================================================

// ParticipantResponse represents a participant in API responses
type ParticipantResponse struct {
	// Unique identifier of the participant
	ID int64 `json:"id"`
	// Name of the participant
	Name string `json:"name"`
	// Time of sign-up (RFC3339, UTC)
	CreatedAt time.Time `json:"created_at"`
	// signed_up, assigned or declined
	Status string `json:"status"`
	// Time of the last status change by the coordination (RFC3339, UTC)
	StatusChangedAt *time.Time `json:"status_changed_at,omitempty"`
	// Whether the coordination added this person without a request
	AddedByAdmin bool `json:"added_by_admin"`
	// Proxy user who signed this person up for someone else. Only in admin responses behind an
	// auth proxy and only when the sign-up was recorded in the activity log.
	AddedBy string `json:"added_by,omitempty"`
}
