package db

import (
	"errors"
	"reflect"
	"strings"
	"testing"

	"github.com/72nd/shifts/internal/model"
)

// coordStatusOf returns the status of a person in a shift, or "" if the person is not listed.
func coordStatusOf(t *testing.T, d *DB, shiftID int64, name string) string {
	t.Helper()
	ps, err := d.getParticipantsByShift(nil, shiftID)
	if err != nil {
		t.Fatalf("getParticipantsByShift: %v", err)
	}
	for _, p := range ps {
		if p.Name == name {
			return p.Status
		}
	}
	return ""
}

// isLocked reports whether a shift is locked (read directly, the DB layer has no shift getter).
func isLocked(t *testing.T, d *DB, shiftID int64) bool {
	t.Helper()
	var locked bool
	if err := d.QueryRow("SELECT is_locked FROM shifts WHERE id = ?", shiftID).Scan(&locked); err != nil {
		t.Fatalf("read is_locked: %v", err)
	}
	return locked
}

// coordCount returns the number of participations in a shift.
func coordCount(t *testing.T, d *DB, shiftID int64) int {
	t.Helper()
	ps, err := d.getParticipantsByShift(nil, shiftID)
	if err != nil {
		t.Fatalf("getParticipantsByShift: %v", err)
	}
	return len(ps)
}

func TestApplyCoordinationOpsStatusChanges(t *testing.T) {
	cases := []struct {
		name string
		// initial is the status Anna has before the operation ("" = not listed)
		initial string
		// opName is the name used in the operation (matched by normalised name)
		opName string
		status string
		// want is the status afterwards ("" = not listed)
		want        string
		wantCreated bool
	}{
		{name: "new person is signed up", initial: "", opName: "Anna", status: "signed_up", want: "signed_up", wantCreated: true},
		{name: "new person is assigned", initial: "", opName: "Anna", status: "assigned", want: "assigned", wantCreated: true},
		{name: "new person is declined", initial: "", opName: "Anna", status: "declined", want: "declined", wantCreated: true},
		{name: "remove of unknown person is a no-op", initial: "", opName: "Anna", status: "remove", want: ""},
		{name: "signed up becomes assigned", initial: "signed_up", opName: "Anna", status: "assigned", want: "assigned"},
		{name: "assigned becomes declined", initial: "assigned", opName: "Anna", status: "declined", want: "declined"},
		{name: "declined becomes signed up", initial: "declined", opName: "Anna", status: "signed_up", want: "signed_up"},
		{name: "remove deletes the participation", initial: "assigned", opName: "Anna", status: "remove", want: ""},
		{name: "name is matched by normalised name", initial: "signed_up", opName: "  anna ", status: "assigned", want: "assigned"},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			d := newTestDB(t)
			plan := newTestPlan(t, d)
			shiftID := newTestShift(t, d, plan.ID, -1)
			if tc.initial != "" {
				if _, err := d.ApplyCoordinationOps(plan.ID, []CoordinationOp{{ShiftID: shiftID, Name: "Anna", Status: tc.initial}}, nil); err != nil {
					t.Fatalf("setup: %v", err)
				}
			}

			res, err := d.ApplyCoordinationOps(plan.ID, []CoordinationOp{{ShiftID: shiftID, Name: tc.opName, Status: tc.status}}, nil)
			if err != nil {
				t.Fatalf("ApplyCoordinationOps: %v", err)
			}
			if res.Applied != 1 {
				t.Errorf("Applied = %d, want 1", res.Applied)
			}
			if got := coordStatusOf(t, d, shiftID, "Anna"); got != tc.want {
				t.Errorf("status = %q, want %q", got, tc.want)
			}
			if created := len(res.Created) == 1; created != tc.wantCreated {
				t.Errorf("created = %v, want %v (result %+v)", created, tc.wantCreated, res.Created)
			}
		})
	}
}

func TestApplyCoordinationOpsCreatedMarksAdminAndKeepsNameAsGiven(t *testing.T) {
	d := newTestDB(t)
	plan := newTestPlan(t, d)
	shiftID := newTestShift(t, d, plan.ID, -1)

	res, err := d.ApplyCoordinationOps(plan.ID, []CoordinationOp{{ShiftID: shiftID, Name: "Ben", Status: "assigned"}}, nil)
	if err != nil {
		t.Fatalf("ApplyCoordinationOps: %v", err)
	}
	if len(res.Created) != 1 || res.Created[0].ShiftID != shiftID || res.Created[0].Name != "Ben" || res.Created[0].ParticipantID == 0 {
		t.Fatalf("Created = %+v", res.Created)
	}
	ps, err := d.getParticipantsByShift(nil, shiftID)
	if err != nil {
		t.Fatal(err)
	}
	if len(ps) != 1 || !ps[0].AddedByAdmin || ps[0].StatusChangedAt == nil || ps[0].ID != res.Created[0].ParticipantID {
		t.Errorf("participant = %+v, want admin-added with status_changed_at set", ps)
	}
}

func TestApplyCoordinationOpsSameNameInOneBatch(t *testing.T) {
	d := newTestDB(t)
	plan := newTestPlan(t, d)
	shiftID := newTestShift(t, d, plan.ID, -1)

	// The second operation finds the participation created by the first one
	res, err := d.ApplyCoordinationOps(plan.ID, []CoordinationOp{
		{ShiftID: shiftID, Name: "Anna", Status: "signed_up"},
		{ShiftID: shiftID, Name: "anna", Status: "assigned"},
	}, nil)
	if err != nil {
		t.Fatalf("ApplyCoordinationOps: %v", err)
	}
	if res.Applied != 2 || len(res.Created) != 1 {
		t.Errorf("Applied = %d, Created = %d; want 2 and 1", res.Applied, len(res.Created))
	}
	if coordCount(t, d, shiftID) != 1 || coordStatusOf(t, d, shiftID, "Anna") != "assigned" {
		t.Errorf("want one participation with status assigned")
	}
}

func TestApplyCoordinationOpsIgnoresCapacity(t *testing.T) {
	d := newTestDB(t)
	plan := newTestPlan(t, d)
	shiftID := newTestShift(t, d, plan.ID, 1)

	ops := []CoordinationOp{
		{ShiftID: shiftID, Name: "Anna", Status: "assigned"},
		{ShiftID: shiftID, Name: "Ben", Status: "assigned"},
	}
	res, err := d.ApplyCoordinationOps(plan.ID, ops, nil)
	if err != nil {
		t.Fatalf("ApplyCoordinationOps: %v", err)
	}
	if res.Applied != 2 || coordCount(t, d, shiftID) != 2 {
		t.Errorf("Applied = %d, participations = %d; want both assigned beyond the capacity of 1", res.Applied, coordCount(t, d, shiftID))
	}
}

func TestDeclinedDoesNotCountAgainstCapacity(t *testing.T) {
	d := newTestDB(t)
	plan := newTestPlan(t, d)
	shiftID := newTestShift(t, d, plan.ID, 1)

	// Anna is listed as declined by the coordination
	if _, err := d.ApplyCoordinationOps(plan.ID, []CoordinationOp{{ShiftID: shiftID, Name: "Anna", Status: "declined"}}, nil); err != nil {
		t.Fatalf("ApplyCoordinationOps: %v", err)
	}

	// The single place is still free for someone else
	if _, err := d.AddParticipant(shiftID, "Ben", nil, false); err != nil {
		t.Fatalf("sign-up of Ben on a shift with one declined participant: %v", err)
	}
	// Now the place is taken
	if _, err := d.AddParticipant(shiftID, "Carl", nil, false); !errors.Is(err, ErrShiftFull) {
		t.Errorf("sign-up of Carl: err = %v, want ErrShiftFull", err)
	}
}

func TestDeclinedPersonCannotSignUpButCanBeRestored(t *testing.T) {
	d := newTestDB(t)
	plan := newTestPlan(t, d)
	shiftID := newTestShift(t, d, plan.ID, -1)

	if _, err := d.ApplyCoordinationOps(plan.ID, []CoordinationOp{{ShiftID: shiftID, Name: "Anna", Status: "declined"}}, nil); err != nil {
		t.Fatalf("ApplyCoordinationOps: %v", err)
	}
	if _, err := d.AddParticipant(shiftID, "anna", nil, false); !errors.Is(err, ErrParticipantDeclined) {
		t.Errorf("self sign-up of declined person: err = %v, want ErrParticipantDeclined", err)
	}

	// Only the coordination can change the status back
	if _, err := d.ApplyCoordinationOps(plan.ID, []CoordinationOp{{ShiftID: shiftID, Name: "Anna", Status: "signed_up"}}, nil); err != nil {
		t.Fatalf("ApplyCoordinationOps: %v", err)
	}
	if got := coordStatusOf(t, d, shiftID, "Anna"); got != "signed_up" {
		t.Errorf("status = %q, want signed_up", got)
	}
}

func TestApplyCoordinationOpsIsAllOrNothing(t *testing.T) {
	d := newTestDB(t)
	plan := newTestPlan(t, d)
	shiftID := newTestShift(t, d, plan.ID, -1)
	other := newTestPlan(t, d)
	foreignShift := newTestShift(t, d, other.ID, -1)

	cases := []struct {
		name string
		ops  []CoordinationOp
		lock []int64
	}{
		{name: "unknown shift after a valid operation", ops: []CoordinationOp{
			{ShiftID: shiftID, Name: "Anna", Status: "assigned"},
			{ShiftID: 999999, Name: "Ben", Status: "assigned"},
		}},
		{name: "shift of another plan", ops: []CoordinationOp{
			{ShiftID: shiftID, Name: "Anna", Status: "assigned"},
			{ShiftID: foreignShift, Name: "Ben", Status: "assigned"},
		}},
		{name: "foreign shift in the lock list", ops: []CoordinationOp{
			{ShiftID: shiftID, Name: "Anna", Status: "assigned"},
		}, lock: []int64{foreignShift}},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			_, err := d.ApplyCoordinationOps(plan.ID, tc.ops, tc.lock)
			if !errors.Is(err, ErrNotFound) {
				t.Fatalf("err = %v, want ErrNotFound", err)
			}
			if coordCount(t, d, shiftID) != 0 {
				t.Errorf("participation of Anna was written despite the failed batch")
			}
			if isLocked(t, d, shiftID) {
				t.Errorf("shift was locked despite the failed batch")
			}
		})
	}
}

func TestApplyCoordinationOpsLocksShifts(t *testing.T) {
	d := newTestDB(t)
	plan := newTestPlan(t, d)
	shiftID := newTestShift(t, d, plan.ID, -1)

	res, err := d.ApplyCoordinationOps(plan.ID, nil, []int64{shiftID})
	if err != nil {
		t.Fatalf("ApplyCoordinationOps: %v", err)
	}
	if res.Applied != 0 || res.Created == nil {
		t.Errorf("result = %+v, want no operations applied and an empty (non-nil) Created", res)
	}
	if !isLocked(t, d, shiftID) {
		t.Error("shift not locked after apply with lock list")
	}
}

// coordDraftOps is a small operation list for the draft tests.
func coordDraftOps(shiftID int64) []model.CoordinationOp {
	return []model.CoordinationOp{
		{ShiftID: shiftID, Name: "Anna", Status: "assigned"},
		{ShiftID: shiftID, Name: "Ben", Status: "declined"},
	}
}

func TestDraftCreateGetUpdateDelete(t *testing.T) {
	d := newTestDB(t)
	plan := newTestPlan(t, d)
	shiftID := newTestShift(t, d, plan.ID, -1)

	created, err := d.CreateDraft(plan.ID, "Variant A", coordDraftOps(shiftID))
	if err != nil {
		t.Fatalf("CreateDraft: %v", err)
	}
	if created.ID == 0 || created.Name != "Variant A" || created.OpCount != 2 || created.AppliedAt != nil {
		t.Fatalf("created = %+v", created)
	}
	if !reflect.DeepEqual(created.Ops, coordDraftOps(shiftID)) {
		t.Errorf("ops = %+v", created.Ops)
	}

	got, err := d.GetDraft(plan.ID, created.ID)
	if err != nil {
		t.Fatalf("GetDraft: %v", err)
	}
	if got.Name != "Variant A" || len(got.Ops) != 2 {
		t.Errorf("GetDraft = %+v", got)
	}

	updated, err := d.UpdateDraft(plan.ID, created.ID, "Variant B", []model.CoordinationOp{{ShiftID: shiftID, Name: "Carl", Status: "remove"}}, false)
	if err != nil {
		t.Fatalf("UpdateDraft: %v", err)
	}
	if updated.Name != "Variant B" || updated.OpCount != 1 || updated.Ops[0].Name != "Carl" {
		t.Errorf("updated = %+v", updated)
	}

	if err := d.DeleteDraft(plan.ID, created.ID); err != nil {
		t.Fatalf("DeleteDraft: %v", err)
	}
	if _, err := d.GetDraft(plan.ID, created.ID); !errors.Is(err, ErrNotFound) {
		t.Errorf("GetDraft after delete: err = %v, want ErrNotFound", err)
	}
	if err := d.DeleteDraft(plan.ID, created.ID); !errors.Is(err, ErrNotFound) {
		t.Errorf("second DeleteDraft: err = %v, want ErrNotFound", err)
	}
}

func TestDraftEmptyOpsAreStoredAsEmptyList(t *testing.T) {
	d := newTestDB(t)
	plan := newTestPlan(t, d)

	created, err := d.CreateDraft(plan.ID, "Empty", nil)
	if err != nil {
		t.Fatalf("CreateDraft: %v", err)
	}
	if created.Ops == nil || created.OpCount != 0 {
		t.Errorf("ops = %#v, op_count = %d; want empty list and 0", created.Ops, created.OpCount)
	}
	list, err := d.ListDrafts(plan.ID)
	if err != nil {
		t.Fatalf("ListDrafts: %v", err)
	}
	if len(list) != 1 || list[0].OpCount != 0 {
		t.Errorf("list = %+v", list)
	}
}

func TestDraftListOrderAndSummary(t *testing.T) {
	d := newTestDB(t)
	plan := newTestPlan(t, d)
	shiftID := newTestShift(t, d, plan.ID, -1)

	// Created within the same second: the later one comes first (id breaks ties)
	a, _ := d.CreateDraft(plan.ID, "A", coordDraftOps(shiftID))
	b, _ := d.CreateDraft(plan.ID, "B", nil)
	c, _ := d.CreateDraft(plan.ID, "C", coordDraftOps(shiftID)[:1])

	list, err := d.ListDrafts(plan.ID)
	if err != nil {
		t.Fatalf("ListDrafts: %v", err)
	}
	var ids []int64
	for _, s := range list {
		ids = append(ids, s.ID)
	}
	if want := []int64{c.ID, b.ID, a.ID}; !reflect.DeepEqual(ids, want) {
		t.Errorf("order = %v, want %v", ids, want)
	}
	if list[0].OpCount != 1 || list[2].OpCount != 2 {
		t.Errorf("op counts = %d, %d", list[0].OpCount, list[2].OpCount)
	}
}

func TestDraftAppliedMarker(t *testing.T) {
	d := newTestDB(t)
	plan := newTestPlan(t, d)
	shiftID := newTestShift(t, d, plan.ID, -1)
	created, _ := d.CreateDraft(plan.ID, "A", coordDraftOps(shiftID))

	marked, err := d.UpdateDraft(plan.ID, created.ID, "A", coordDraftOps(shiftID), true)
	if err != nil {
		t.Fatalf("UpdateDraft applied: %v", err)
	}
	if marked.AppliedAt == nil || *marked.AppliedAt == "" {
		t.Fatalf("applied_at not set: %+v", marked)
	}
	first := *marked.AppliedAt

	// A later update without the flag keeps the earlier applied_at
	kept, err := d.UpdateDraft(plan.ID, created.ID, "A renamed", coordDraftOps(shiftID), false)
	if err != nil {
		t.Fatalf("UpdateDraft: %v", err)
	}
	if kept.AppliedAt == nil || *kept.AppliedAt != first {
		t.Errorf("applied_at = %v, want %s to stay", kept.AppliedAt, first)
	}
	if !strings.HasPrefix(first, "20") {
		t.Errorf("applied_at = %q, want RFC3339", first)
	}
}

func TestDraftsAreScopedToPlan(t *testing.T) {
	d := newTestDB(t)
	plan := newTestPlan(t, d)
	other := newTestPlan(t, d)
	created, err := d.CreateDraft(plan.ID, "A", nil)
	if err != nil {
		t.Fatalf("CreateDraft: %v", err)
	}

	if _, err := d.GetDraft(other.ID, created.ID); !errors.Is(err, ErrNotFound) {
		t.Errorf("GetDraft of other plan: err = %v, want ErrNotFound", err)
	}
	if _, err := d.UpdateDraft(other.ID, created.ID, "X", nil, false); !errors.Is(err, ErrNotFound) {
		t.Errorf("UpdateDraft of other plan: err = %v, want ErrNotFound", err)
	}
	if err := d.DeleteDraft(other.ID, created.ID); !errors.Is(err, ErrNotFound) {
		t.Errorf("DeleteDraft of other plan: err = %v, want ErrNotFound", err)
	}
	if list, _ := d.ListDrafts(other.ID); len(list) != 0 {
		t.Errorf("other plan lists %d drafts, want 0", len(list))
	}

	// The variant is untouched by the failed calls
	got, err := d.GetDraft(plan.ID, created.ID)
	if err != nil || got.Name != "A" {
		t.Errorf("draft changed or lost: %+v, %v", got, err)
	}
}

func TestDraftUnknownID(t *testing.T) {
	d := newTestDB(t)
	plan := newTestPlan(t, d)

	if _, err := d.GetDraft(plan.ID, 424242); !errors.Is(err, ErrNotFound) {
		t.Errorf("GetDraft: err = %v, want ErrNotFound", err)
	}
	if _, err := d.UpdateDraft(plan.ID, 424242, "X", nil, false); !errors.Is(err, ErrNotFound) {
		t.Errorf("UpdateDraft: err = %v, want ErrNotFound", err)
	}
	if err := d.DeleteDraft(plan.ID, 424242); !errors.Is(err, ErrNotFound) {
		t.Errorf("DeleteDraft: err = %v, want ErrNotFound", err)
	}
}

func TestDraftLimitPerPlan(t *testing.T) {
	d := newTestDB(t)
	plan := newTestPlan(t, d)
	other := newTestPlan(t, d)

	for i := 0; i < MaxDraftsPerPlan; i++ {
		if _, err := d.CreateDraft(plan.ID, "V", nil); err != nil {
			t.Fatalf("CreateDraft %d: %v", i+1, err)
		}
	}
	if _, err := d.CreateDraft(plan.ID, "one too many", nil); !errors.Is(err, ErrLimitReached) {
		t.Errorf("CreateDraft over the limit: err = %v, want ErrLimitReached", err)
	}
	// The limit is per plan
	if _, err := d.CreateDraft(other.ID, "V", nil); err != nil {
		t.Errorf("CreateDraft of other plan: %v", err)
	}
	// Deleting one frees a slot
	list, _ := d.ListDrafts(plan.ID)
	if err := d.DeleteDraft(plan.ID, list[0].ID); err != nil {
		t.Fatalf("DeleteDraft: %v", err)
	}
	if _, err := d.CreateDraft(plan.ID, "again", nil); err != nil {
		t.Errorf("CreateDraft after delete: %v", err)
	}
}

// A variant may only refer to shifts of its own plan: a shift of another plan or a missing one is
// refused when the variant is saved, not only when it is applied.
func TestDraftRejectsShiftsOutsideThePlan(t *testing.T) {
	d := newTestDB(t)
	plan := newTestPlan(t, d)
	other := newTestPlan(t, d)
	own := newTestShift(t, d, plan.ID, 2)
	foreign := newTestShift(t, d, other.ID, 2)

	for name, shiftID := range map[string]int64{"shift of another plan": foreign, "missing shift": 999999} {
		if _, err := d.CreateDraft(plan.ID, "A", coordDraftOps(shiftID)); !errors.Is(err, ErrInvalidShift) {
			t.Errorf("CreateDraft with %s: err = %v, want ErrInvalidShift", name, err)
		}
	}
	if list, _ := d.ListDrafts(plan.ID); len(list) != 0 {
		t.Errorf("refused variants were stored: %d", len(list))
	}

	created, err := d.CreateDraft(plan.ID, "A", coordDraftOps(own))
	if err != nil {
		t.Fatalf("CreateDraft with own shift: %v", err)
	}
	if _, err := d.UpdateDraft(plan.ID, created.ID, "A", coordDraftOps(foreign), false); !errors.Is(err, ErrInvalidShift) {
		t.Errorf("UpdateDraft with foreign shift: err = %v, want ErrInvalidShift", err)
	}
	got, _ := d.GetDraft(plan.ID, created.ID)
	if got == nil || got.Ops[0].ShiftID != own {
		t.Errorf("variant changed by the refused update: %+v", got)
	}
}
