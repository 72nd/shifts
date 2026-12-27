package db

import (
	"errors"
	"fmt"
)

// Sentinel errors for the database layer.
// Use errors.Is() to check for these errors in handlers.
var (
	// ErrShiftFull is returned when trying to add a participant to a full shift
	ErrShiftFull = errors.New("shift is already full")

	// ErrShiftPlaceholder is returned when someone is to be assigned to a shift with 0 places
	ErrShiftPlaceholder = errors.New("shift is a placeholder without places")

	// ErrParticipantExists is returned when a participant with the same name already exists in a shift
	ErrParticipantExists = errors.New("participant already exists in this shift")

	// ErrNotFound is returned when a requested resource does not exist
	ErrNotFound = errors.New("resource not found")

	// ErrInvalidPassword is returned when password validation fails
	ErrInvalidPassword = errors.New("invalid password")

	// ErrTooManyAttempts is returned when too many wrong admin passwords were entered for a plan
	ErrTooManyAttempts = errors.New("too many failed password attempts")

	// ErrNoPermission is returned when the operation is not allowed for the given resource
	ErrNoPermission = errors.New("no permission for this resource")

	// ErrSchemaTooNew is returned when the database was migrated by a newer version of the software
	ErrSchemaTooNew = errors.New("database schema is newer than this version of the software")

	// ErrInvalidRequired is returned when the required field has an invalid value
	ErrInvalidRequired = errors.New("required participants must be -1 (unlimited), 0 (placeholder) or a positive number")

	// ErrShiftLocked is returned when a sign-up or removal hits a shift that was locked in the meantime
	ErrShiftLocked = errors.New("shift is locked")

	// ErrParticipantDeclined is returned when a person tries to sign up for a shift where they are already listed as declined
	ErrParticipantDeclined = errors.New("participant is listed as declined in this shift")

	// ErrPersonExists is returned when renaming a person to a name that is already taken (without merging)
	ErrPersonExists = errors.New("a person with this name already exists")

	// ErrPersonNotFound is returned when a person does not exist in the plan
	ErrPersonNotFound = errors.New("person not found")

	// ErrAttendanceOrder is returned when the attendance of a person would end before it starts
	ErrAttendanceOrder = errors.New("attendance ends before it starts")

	// ErrFieldNotFound is returned when a person field does not exist in the plan
	ErrFieldNotFound = errors.New("field not found")

	// ErrLimitReached is returned when a per-plan limit (for example the number of lab variants) is reached
	ErrLimitReached = errors.New("limit reached")

	// ErrInvalidShift is returned when a lab variant refers to a shift that is not part of the plan
	ErrInvalidShift = errors.New("shift is not part of this plan")

	// ErrExternalIDExists is returned when two program items of a plan would get the same external ID
	ErrExternalIDExists = errors.New("another program item has this external_id")
)

// ImportRowError names the row (index) of an import that failed.
type ImportRowError struct {
	Row int
	Err error
}

func (e *ImportRowError) Error() string { return fmt.Sprintf("import row %d: %v", e.Row, e.Err) }

func (e *ImportRowError) Unwrap() error { return e.Err }
