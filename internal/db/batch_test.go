package db

import (
	"testing"
	"time"

	"github.com/72nd/shifts/internal/model"
)

// TestBatchUpdateAndDeleteAreAllOrNothing: an item that fails inside the transaction rolls back
// the items before and after it.
func TestBatchUpdateAndDeleteAreAllOrNothing(t *testing.T) {
	d := newTestDB(t)
	plan := newTestPlan(t, d)
	a := newTestShift(t, d, plan.ID, 2)
	b := newTestShift(t, d, plan.ID, 2)

	duration := 90
	res, changes, err := d.UpdateShiftsBatch([]ShiftBatchUpdate{
		{ID: a, Duration: &duration},
		{ID: b}, // nothing to update
	}, plan.ID, nil)
	if err != nil {
		t.Fatal(err)
	}
	if len(res.Success) != 0 || len(res.Failed) != 1 || res.Failed[0].Index != 1 || len(changes) != 0 {
		t.Errorf("update: success %v, failed %v, changes %v", res.Success, res.Failed, changes)
	}
	if s, _ := d.GetShiftByID(a); s == nil || s.Duration != 60 {
		t.Errorf("first update was committed: %+v", s)
	}

	del, err := d.DeleteShiftsBatch([]int64{a, b, a}, plan.ID) // the third is gone already
	if err != nil {
		t.Fatal(err)
	}
	if len(del.Success) != 0 || len(del.Failed) != 1 || del.Failed[0].Index != 2 || del.Failed[0].Code != "not_found" {
		t.Errorf("delete: success %v, failed %v", del.Success, del.Failed)
	}
	for _, id := range []int64{a, b} {
		if s, err := d.GetShiftByID(id); err != nil || s == nil {
			t.Errorf("shift %d was deleted: %v", id, err)
		}
	}
}

// TestBatchCreateIsAllOrNothing: an insert that fails leaves none of the other shifts behind.
func TestBatchCreateIsAllOrNothing(t *testing.T) {
	d := newTestDB(t)
	plan := newTestPlan(t, d)
	types, err := d.GetShiftTypesByPlan(plan.ID)
	if err != nil {
		t.Fatal(err)
	}
	if len(types) == 0 {
		newTestShift(t, d, plan.ID, 1)
		if types, err = d.GetShiftTypesByPlan(plan.ID); err != nil {
			t.Fatal(err)
		}
	}
	before, err := d.GetShiftsByType(types[0].ID)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := d.Exec(`CREATE TRIGGER fail_insert BEFORE INSERT ON shifts WHEN NEW.duration = 13
		BEGIN SELECT RAISE(ABORT, 'boom'); END`); err != nil {
		t.Fatal(err)
	}

	start := model.NewDateTime(time.Date(2026, 8, 1, 10, 0, 0, 0, time.UTC))
	_, err = d.CreateShiftsBatch([]NewShift{
		{TypeID: types[0].ID, StartTime: start, Duration: 60, Required: 1},
		{TypeID: types[0].ID, StartTime: start, Duration: 13, Required: 1},
	}, plan.ID)
	if err == nil {
		t.Error("expected an error")
	}
	after, err := d.GetShiftsByType(types[0].ID)
	if err != nil {
		t.Fatal(err)
	}
	if len(after) != len(before) {
		t.Errorf("shifts were committed: %d before, %d after", len(before), len(after))
	}
}
