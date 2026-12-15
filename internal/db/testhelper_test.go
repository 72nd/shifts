package db

import (
	"io"
	"log/slog"
	"path/filepath"
	"testing"

	"github.com/72nd/shifts/internal/model"
)

// newTestDB creates a fresh database in a temporary directory and closes it when the test ends.
func newTestDB(t *testing.T) *DB {
	t.Helper()
	d, err := New(filepath.Join(t.TempDir(), "test.db"), slog.New(slog.NewTextHandler(io.Discard, nil)))
	if err != nil {
		t.Fatalf("New: %v", err)
	}
	t.Cleanup(func() { d.Close() })
	return d
}

// mustDate parses a calendar day and fails the test on error.
func mustDate(t *testing.T, s string) model.Date {
	t.Helper()
	d, err := model.ParseDate(s)
	if err != nil {
		t.Fatalf("ParseDate(%q): %v", s, err)
	}
	return d
}

// mustDateTime parses a floating shift time and fails the test on error.
func mustDateTime(t *testing.T, s string) model.DateTime {
	t.Helper()
	dt, err := model.ParseDateTime(s)
	if err != nil {
		t.Fatalf("ParseDateTime(%q): %v", s, err)
	}
	return dt
}

// newTestPlan creates a plan with the example data of CreateShiftPlan and returns it.
func newTestPlan(t *testing.T, d *DB) *ShiftPlan {
	t.Helper()
	plan, err := d.CreateShiftPlan(NewShiftPlan{
		TitleEN:         "Test plan",
		StartDate:       mustDate(t, "2026-07-01"),
		EndDate:         mustDate(t, "2026-07-03"),
		DayBoundaryTime: "04:00",
	})
	if err != nil {
		t.Fatalf("CreateShiftPlan: %v", err)
	}
	return plan
}

// newTestShift creates a shift of the plan's first shift type and returns its ID.
func newTestShift(t *testing.T, d *DB, planID int64, required int) int64 {
	t.Helper()
	var typeID int64
	if err := d.QueryRow("SELECT id FROM shift_types WHERE plan_id = ? ORDER BY sort_order LIMIT 1", planID).Scan(&typeID); err != nil {
		t.Fatalf("find shift type: %v", err)
	}
	s, err := d.CreateShift(NewShift{
		TypeID:    typeID,
		StartTime: mustDateTime(t, "2026-07-01T09:00:00"),
		Duration:  60,
		Required:  required,
	})
	if err != nil {
		t.Fatalf("CreateShift: %v", err)
	}
	return s.ID
}
