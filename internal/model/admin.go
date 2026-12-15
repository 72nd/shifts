package model

// =============================================================================
// Admin Request DTOs
// =============================================================================

// VerifyAdminRequest represents a request to verify admin password
type VerifyAdminRequest struct {
	// Admin password to verify
	Password string `json:"password" validate:"required"`
}

// =============================================================================
// Admin Response DTOs
// =============================================================================

// VerifyAdminResponse represents a response to admin verification
type VerifyAdminResponse struct {
	// Token to use for admin operations
	Token string `json:"token"`
}
