package db

import (
	"errors"
	"testing"
)

// TestShiftCapacity fills a shift up to its required count and expects ErrShiftFull after that.
func TestShiftCapacity(t *testing.T) {
	d := newTestDB(t)
	plan := newTestPlan(t, d)
	shiftID := newTestShift(t, d, plan.ID, 2)

	for _, name := range []string{"Anna", "Ben"} {
		if _, err := d.AddParticipant(shiftID, name, nil, false); err != nil {
			t.Fatalf("AddParticipant(%q): %v", name, err)
		}
	}
	_, err := d.AddParticipant(shiftID, "Cem", nil, false)
	if !errors.Is(err, ErrShiftFull) {
		t.Fatalf("third participant: err = %v, want ErrShiftFull", err)
	}

	shift, err := d.GetShiftByID(shiftID)
	if err != nil || shift == nil {
		t.Fatalf("GetShiftByID: %v", err)
	}
	if len(shift.Participants) != 2 {
		t.Fatalf("participants = %d, want 2", len(shift.Participants))
	}

	// Removing one person frees a place again
	if err := d.RemoveParticipant(shiftID, "Ben", false); err != nil {
		t.Fatalf("RemoveParticipant: %v", err)
	}
	if _, err := d.AddParticipant(shiftID, "Cem", nil, false); err != nil {
		t.Fatalf("AddParticipant after removal: %v", err)
	}
}

// TestParticipantDuplicateName rejects the same person again, ignoring case.
func TestParticipantDuplicateName(t *testing.T) {
	d := newTestDB(t)
	plan := newTestPlan(t, d)
	shiftID := newTestShift(t, d, plan.ID, 5)

	if _, err := d.AddParticipant(shiftID, "Anna", nil, false); err != nil {
		t.Fatalf("AddParticipant: %v", err)
	}
	_, err := d.AddParticipant(shiftID, "anna", nil, false)
	if !errors.Is(err, ErrParticipantExists) {
		t.Fatalf("duplicate name: err = %v, want ErrParticipantExists", err)
	}
}

// TestLockedShift checks that a locked shift accepts sign-ups and removals only with allowLocked.
func TestLockedShift(t *testing.T) {
	d := newTestDB(t)
	plan := newTestPlan(t, d)
	shiftID := newTestShift(t, d, plan.ID, 5)

	if _, err := d.AddParticipant(shiftID, "Anna", nil, false); err != nil {
		t.Fatalf("AddParticipant before lock: %v", err)
	}
	if err := d.LockShift(shiftID); err != nil {
		t.Fatalf("LockShift: %v", err)
	}

	if _, err := d.AddParticipant(shiftID, "Ben", nil, false); !errors.Is(err, ErrShiftLocked) {
		t.Fatalf("sign-up on locked shift: err = %v, want ErrShiftLocked", err)
	}
	if err := d.RemoveParticipant(shiftID, "Anna", false); !errors.Is(err, ErrShiftLocked) {
		t.Fatalf("removal on locked shift: err = %v, want ErrShiftLocked", err)
	}

	// The admin may still act on a locked shift
	if _, err := d.AddParticipant(shiftID, "Ben", nil, true); err != nil {
		t.Fatalf("admin sign-up on locked shift: %v", err)
	}
	if err := d.RemoveParticipant(shiftID, "Anna", true); err != nil {
		t.Fatalf("admin removal on locked shift: %v", err)
	}

	if err := d.UnlockShift(shiftID); err != nil {
		t.Fatalf("UnlockShift: %v", err)
	}
	if _, err := d.AddParticipant(shiftID, "Cem", nil, false); err != nil {
		t.Fatalf("sign-up after unlock: %v", err)
	}
}

// TestCreateShiftRejectsInvalidRequired checks the required field: -1 (unlimited), 0 (placeholder) or more.
func TestCreateShiftRejectsInvalidRequired(t *testing.T) {
	d := newTestDB(t)
	plan := newTestPlan(t, d)
	var typeID int64
	if err := d.QueryRow("SELECT id FROM shift_types WHERE plan_id = ? LIMIT 1", plan.ID).Scan(&typeID); err != nil {
		t.Fatalf("find shift type: %v", err)
	}
	for _, required := range []int{-2, -3} {
		_, err := d.CreateShift(NewShift{TypeID: typeID, StartTime: mustDateTime(t, "2026-07-01T09:00:00"), Duration: 60, Required: required})
		if !errors.Is(err, ErrInvalidRequired) {
			t.Errorf("required %d: err = %v, want ErrInvalidRequired", required, err)
		}
	}
}
