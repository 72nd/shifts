package model

// =============================================================================
// Coordination DTOs (see prj/coordination-plan.md)
// =============================================================================

// CoordinationOp sets the status of one person in one shift
type CoordinationOp struct {
	// Shift the operation refers to
	ShiftID int64 `json:"shift_id"`
	// Name of the person (matched by normalised name)
	Name string `json:"name"`
	// New status: signed_up, assigned, declined, or remove (deletes the participation)
	Status string `json:"status"`
}

// CoordinationApplyRequest applies many operations atomically
type CoordinationApplyRequest struct {
	// Operations in order
	Ops []CoordinationOp `json:"ops"`
	// Shifts to lock after the operations
	Lock []int64 `json:"lock"`
}

// CoordinationCreated reports a participation created by an operation
type CoordinationCreated struct {
	ShiftID       int64  `json:"shift_id"`
	ParticipantID int64  `json:"participant_id"`
	Name          string `json:"name"`
}

// CoordinationApplyResponse is the result of an apply request
type CoordinationApplyResponse struct {
	// Number of operations applied
	Applied int `json:"applied"`
	// Participations that were created (for undo)
	Created []CoordinationCreated `json:"created"`
}

// =============================================================================
// Person fields
// =============================================================================

// FieldOption is one option of a choice field (the position is the level)
type FieldOption struct {
	ID string `json:"id,omitempty"`
	DE string `json:"de"`
	EN string `json:"en"`
}

// PlanFieldRequest creates or updates a person field
type PlanFieldRequest struct {
	LabelDE *string `json:"label_de"`
	LabelEN string  `json:"label_en"`
	// choice, number, boolean or text
	Kind string `json:"kind"`
	// Options of a choice field (2 to 10), lowest level first
	Options []FieldOption `json:"options"`
	// Who fills in the field: participant or admin
	EditableBy string `json:"editable_by"`
	// Required when signing up (only for participant fields)
	Required bool `json:"required"`
	// Participants may read the value of an admin field (ignored for participant fields)
	VisibleToParticipants bool `json:"visible_to_participants"`
}

// PlanFieldResponse is a person field of a plan
type PlanFieldResponse struct {
	ID         int64         `json:"id"`
	SortOrder  int           `json:"sort_order"`
	LabelDE    *string       `json:"label_de"`
	LabelEN    string        `json:"label_en"`
	Kind       string        `json:"kind"`
	Options    []FieldOption `json:"options"`
	EditableBy string        `json:"editable_by"`
	Required   bool          `json:"required"`

	VisibleToParticipants bool `json:"visible_to_participants"`
}

// FieldOrderRequest sets the order of the person fields
type FieldOrderRequest struct {
	FieldIDs []int64 `json:"field_ids"`
}

// =============================================================================
// People
// =============================================================================

// PersonResponse is the stored data of a person
type PersonResponse struct {
	Name            string    `json:"name"`
	AvailableFrom   *DateTime `json:"available_from"`
	AvailableUntil  *DateTime `json:"available_until"`
	TargetMinutes   *int      `json:"target_minutes"`
	PrefersLongDays bool      `json:"prefers_long_days"`
	// Field values by field ID; a choice value is the option ID
	Values map[string]any `json:"values"`
}

// PersonWriteRequest creates or completely replaces a person
type PersonWriteRequest struct {
	Name            string         `json:"name"`
	AvailableFrom   *DateTime      `json:"available_from"`
	AvailableUntil  *DateTime      `json:"available_until"`
	TargetMinutes   *int           `json:"target_minutes"`
	PrefersLongDays bool           `json:"prefers_long_days"`
	Values          map[string]any `json:"values"`
}

// PersonInput is what a participant can send when signing up
type PersonInput struct {
	AvailableFrom  *DateTime      `json:"available_from,omitempty"`
	AvailableUntil *DateTime      `json:"available_until,omitempty"`
	Values         map[string]any `json:"values,omitempty"`
}

// PeopleImportRequest creates many people by name, or creates and updates them with details
type PeopleImportRequest struct {
	// Names only: existing people are skipped
	Names []string `json:"names,omitempty"`
	// People with details; used instead of names
	People []PersonImport `json:"people,omitempty"`
}

// PersonImport is one person of an import. Omitted properties keep the stored value.
type PersonImport struct {
	Name            string    `json:"name"`
	AvailableFrom   *DateTime `json:"available_from,omitempty"`
	AvailableUntil  *DateTime `json:"available_until,omitempty"`
	TargetMinutes   *int      `json:"target_minutes,omitempty"`
	ResetTarget     bool      `json:"reset_target,omitempty"` // back to the plan default; not with target_minutes
	PrefersLongDays *bool     `json:"prefers_long_days,omitempty"`
	// Field values by field ID; null removes the value, omitted fields stay
	Values map[string]any `json:"values,omitempty"`
}

// PeopleDeleteRequest deletes the stored details of several people (participations stay)
type PeopleDeleteRequest struct {
	Names []string `json:"names"`
}

// PeopleDeleteResponse counts the people whose details were deleted
type PeopleDeleteResponse struct {
	Deleted int `json:"deleted"`
}

// PeopleImportResponse counts the result of an import
type PeopleImportResponse struct {
	Created int `json:"created"`
	Updated int `json:"updated"`
	Skipped int `json:"skipped"`
}

// PersonRenameRequest renames or merges a person
type PersonRenameRequest struct {
	From string `json:"from"`
	To   string `json:"to"`
	// Merge into an existing person with the target name
	Merge bool `json:"merge"`
}

// PersonLookupResponse is the public view of a person's participant fields
type PersonLookupResponse struct {
	Exists         bool           `json:"exists"`
	AvailableFrom  *DateTime      `json:"available_from"`
	AvailableUntil *DateTime      `json:"available_until"`
	Values         map[string]any `json:"values"`
}

// CoordinationDraftSummary is a saved lab variant without its operations
type CoordinationDraftSummary struct {
	ID        int64  `json:"id"`
	Name      string `json:"name"`
	OpCount   int    `json:"op_count"`
	CreatedAt string `json:"created_at"`
	UpdatedAt string `json:"updated_at"`
	// Set when the variant was marked as applied (RFC3339, UTC)
	AppliedAt *string `json:"applied_at"`
}

// CoordinationDraft is a saved lab variant with its operations
type CoordinationDraft struct {
	CoordinationDraftSummary
	Ops []CoordinationOp `json:"ops"`
}

// CoordinationDraftRequest creates or completely replaces a variant
type CoordinationDraftRequest struct {
	Name string           `json:"name"`
	Ops  []CoordinationOp `json:"ops"`
	// On update: true sets applied_at to now
	Applied bool `json:"applied"`
}
