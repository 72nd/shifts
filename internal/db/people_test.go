package db

import (
	"database/sql"
	"errors"
	"fmt"
	"reflect"
	"testing"

	"github.com/72nd/shifts/internal/model"
	"github.com/72nd/shifts/internal/util"
)

// participantEntries returns "name|status" for every participation in a shift, ordered by ID.
func participantEntries(t *testing.T, d *DB, shiftID int64) []string {
	t.Helper()
	rows, err := d.Query(`SELECT name, status FROM participants WHERE shift_id = ? ORDER BY id`, shiftID)
	if err != nil {
		t.Fatalf("query participants: %v", err)
	}
	defer rows.Close()
	out := []string{}
	for rows.Next() {
		var name, status string
		if err := rows.Scan(&name, &status); err != nil {
			t.Fatalf("scan participant: %v", err)
		}
		out = append(out, name+"|"+status)
	}
	if err := rows.Err(); err != nil {
		t.Fatalf("rows: %v", err)
	}
	return out
}

// participantIDOf returns the ID of the participation of name in a shift, or 0 if there is none.
func participantIDOf(t *testing.T, d *DB, shiftID int64, name string) int64 {
	t.Helper()
	var id int64
	err := d.QueryRow(`SELECT id FROM participants WHERE shift_id = ? AND name = ?`, shiftID, name).Scan(&id)
	if err != nil && !errors.Is(err, sql.ErrNoRows) {
		t.Fatalf("participant id: %v", err)
	}
	return id
}

// setStatus sets the status of a participation directly in the database (the admin and
// coordination code paths are not needed for these tests).
func setStatus(t *testing.T, d *DB, shiftID int64, name, status string) {
	t.Helper()
	if _, err := d.Exec(`UPDATE participants SET status = ? WHERE shift_id = ? AND name = ?`, status, shiftID, name); err != nil {
		t.Fatalf("set status: %v", err)
	}
}

// addPerson adds a participation without any person data.
func addPerson(t *testing.T, d *DB, shiftID int64, name string) {
	t.Helper()
	if _, err := d.AddParticipant(shiftID, name, nil, false); err != nil {
		t.Fatalf("AddParticipant(%q): %v", name, err)
	}
}

// upsertPerson creates or replaces a person row and fails the test on error.
func upsertPerson(t *testing.T, d *DB, planID int64, in PlanPersonWrite) *PlanPerson {
	t.Helper()
	p, err := d.UpsertPerson(planID, in)
	if err != nil {
		t.Fatalf("UpsertPerson(%q): %v", in.Name, err)
	}
	return p
}

// mustGetPerson loads a person by name and fails the test if it does not exist.
func mustGetPerson(t *testing.T, d *DB, planID int64, name string) *PlanPerson {
	t.Helper()
	p, err := d.GetPersonByName(planID, name)
	if err != nil {
		t.Fatalf("GetPersonByName(%q): %v", name, err)
	}
	if p == nil {
		t.Fatalf("GetPersonByName(%q): no person", name)
	}
	return p
}

// TestPersonRenameSimple renames a person with participations and a person row to a new name.
func TestPersonRenameSimple(t *testing.T) {
	d := newTestDB(t)
	plan := newTestPlan(t, d)
	shift1 := newTestShift(t, d, plan.ID, 5)
	shift2 := newTestShift(t, d, plan.ID, 5)
	addPerson(t, d, shift1, "Anna")
	addPerson(t, d, shift2, "Anna")
	before := upsertPerson(t, d, plan.ID, PlanPersonWrite{Name: "Anna", TargetMinutes: intPtr(120)})

	if err := d.RenamePerson(plan.ID, "Anna", "Anne", false); err != nil {
		t.Fatalf("RenamePerson: %v", err)
	}

	for _, shiftID := range []int64{shift1, shift2} {
		if got := participantEntries(t, d, shiftID); !reflect.DeepEqual(got, []string{"Anne|signed_up"}) {
			t.Errorf("shift %d participants = %v, want [Anne|signed_up]", shiftID, got)
		}
	}
	p := mustGetPerson(t, d, plan.ID, "Anne")
	if p.ID != before.ID {
		t.Errorf("person ID = %d, want unchanged %d", p.ID, before.ID)
	}
	if p.DisplayName != "Anne" {
		t.Errorf("DisplayName = %q, want Anne", p.DisplayName)
	}
	if p.NameKey != util.PersonKey("Anne") {
		t.Errorf("NameKey = %q, want %q", p.NameKey, util.PersonKey("Anne"))
	}
	if p.TargetMinutes == nil || *p.TargetMinutes != 120 {
		t.Errorf("TargetMinutes = %v, want 120", p.TargetMinutes)
	}
	if old, err := d.GetPersonByName(plan.ID, "Anna"); err != nil || old != nil {
		t.Errorf("old name still has a person row: %v, %v", old, err)
	}
}

// TestPersonRenameSpellingOnly changes only the spelling of a name; the key stays the same.
func TestPersonRenameSpellingOnly(t *testing.T) {
	d := newTestDB(t)
	plan := newTestPlan(t, d)
	shiftID := newTestShift(t, d, plan.ID, 5)
	addPerson(t, d, shiftID, "Anna")
	before := upsertPerson(t, d, plan.ID, PlanPersonWrite{Name: "Anna"})

	// Without merge: same person, so no ErrPersonExists
	if err := d.RenamePerson(plan.ID, "Anna", "ANNA", false); err != nil {
		t.Fatalf("RenamePerson: %v", err)
	}

	if got := participantEntries(t, d, shiftID); !reflect.DeepEqual(got, []string{"ANNA|signed_up"}) {
		t.Errorf("participants = %v, want [ANNA|signed_up]", got)
	}
	p := mustGetPerson(t, d, plan.ID, "anna")
	if p.ID != before.ID || p.DisplayName != "ANNA" {
		t.Errorf("person = id %d display %q, want id %d display ANNA", p.ID, p.DisplayName, before.ID)
	}
}

// TestPersonRenameSpellingOnlyWithoutRow changes only the spelling of a person who has no person row.
func TestPersonRenameSpellingOnlyWithoutRow(t *testing.T) {
	d := newTestDB(t)
	plan := newTestPlan(t, d)
	shiftID := newTestShift(t, d, plan.ID, 5)
	addPerson(t, d, shiftID, "Anna")

	if err := d.RenamePerson(plan.ID, "Anna", "anna", false); err != nil {
		t.Fatalf("RenamePerson: %v", err)
	}
	if got := participantEntries(t, d, shiftID); !reflect.DeepEqual(got, []string{"anna|signed_up"}) {
		t.Errorf("participants = %v, want [anna|signed_up]", got)
	}
	if p, err := d.GetPersonByName(plan.ID, "anna"); err != nil || p != nil {
		t.Errorf("GetPersonByName = %v, %v; want nil, nil (no row was created)", p, err)
	}
}

// TestPersonRenameTargetExists checks that renaming onto a taken name fails without merge and changes nothing.
func TestPersonRenameTargetExists(t *testing.T) {
	tests := []struct {
		name  string
		setup func(t *testing.T, d *DB, planID, shiftID int64)
	}{
		{
			name: "target has participation",
			setup: func(t *testing.T, d *DB, planID, shiftID int64) {
				addPerson(t, d, shiftID, "Ben")
			},
		},
		{
			name: "target has only a person row",
			setup: func(t *testing.T, d *DB, planID, shiftID int64) {
				upsertPerson(t, d, planID, PlanPersonWrite{Name: "Ben"})
			},
		},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			d := newTestDB(t)
			plan := newTestPlan(t, d)
			shiftID := newTestShift(t, d, plan.ID, 5)
			addPerson(t, d, shiftID, "Anna")
			upsertPerson(t, d, plan.ID, PlanPersonWrite{Name: "Anna"})
			tt.setup(t, d, plan.ID, shiftID)
			wantBefore := participantEntries(t, d, shiftID)

			err := d.RenamePerson(plan.ID, "Anna", "Ben", false)
			if !errors.Is(err, ErrPersonExists) {
				t.Fatalf("RenamePerson: err = %v, want ErrPersonExists", err)
			}
			if got := participantEntries(t, d, shiftID); !reflect.DeepEqual(got, wantBefore) {
				t.Errorf("participants changed: %v, want %v", got, wantBefore)
			}
			mustGetPerson(t, d, plan.ID, "Anna")
		})
	}
}

// TestPersonRenameUnknownSource returns ErrPersonNotFound when the source name does not exist.
func TestPersonRenameUnknownSource(t *testing.T) {
	for _, merge := range []bool{false, true} {
		t.Run(fmt.Sprintf("merge=%v", merge), func(t *testing.T) {
			d := newTestDB(t)
			plan := newTestPlan(t, d)
			shiftID := newTestShift(t, d, plan.ID, 5)
			addPerson(t, d, shiftID, "Ben")

			err := d.RenamePerson(plan.ID, "Nobody", "Anna", merge)
			if !errors.Is(err, ErrPersonNotFound) {
				t.Fatalf("err = %v, want ErrPersonNotFound", err)
			}
			if got := participantEntries(t, d, shiftID); !reflect.DeepEqual(got, []string{"Ben|signed_up"}) {
				t.Errorf("participants changed: %v", got)
			}
		})
	}
}

// TestPersonMergeDifferentShifts merges two people who are in different shifts.
func TestPersonMergeDifferentShifts(t *testing.T) {
	d := newTestDB(t)
	plan := newTestPlan(t, d)
	shift1 := newTestShift(t, d, plan.ID, 5)
	shift2 := newTestShift(t, d, plan.ID, 5)
	addPerson(t, d, shift1, "Anna")
	addPerson(t, d, shift2, "Ben")
	setStatus(t, d, shift2, "Ben", StatusAssigned)

	if err := d.RenamePerson(plan.ID, "Anna", "Ben", true); err != nil {
		t.Fatalf("RenamePerson merge: %v", err)
	}

	if got := participantEntries(t, d, shift1); !reflect.DeepEqual(got, []string{"Ben|signed_up"}) {
		t.Errorf("shift1 = %v, want [Ben|signed_up]", got)
	}
	if got := participantEntries(t, d, shift2); !reflect.DeepEqual(got, []string{"Ben|assigned"}) {
		t.Errorf("shift2 = %v, want [Ben|assigned]", got)
	}
	if p, err := d.GetPersonByName(plan.ID, "Ben"); err != nil || p != nil {
		t.Errorf("rename without person rows created one: %v, %v", p, err)
	}
}

// TestPersonMergeSameShift covers both participations of the merged people in one shift.
// The stronger status wins; with equal status the target's participation is kept.
func TestPersonMergeSameShift(t *testing.T) {
	tests := []struct {
		name         string
		fromStatus   string // status of the source (renamed person)
		toStatus     string // status of the target (existing person)
		wantStatus   string
		wantSurvivor string // "from" or "to": whose row ID survives
	}{
		{"source assigned, target signed up", StatusAssigned, StatusSignedUp, StatusAssigned, "from"},
		{"source signed up, target assigned", StatusSignedUp, StatusAssigned, StatusAssigned, "to"},
		{"both signed up", StatusSignedUp, StatusSignedUp, StatusSignedUp, "to"},
		{"both assigned", StatusAssigned, StatusAssigned, StatusAssigned, "to"},
		{"source declined, target signed up", StatusDeclined, StatusSignedUp, StatusSignedUp, "to"},
		{"source signed up, target declined", StatusSignedUp, StatusDeclined, StatusSignedUp, "from"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			d := newTestDB(t)
			plan := newTestPlan(t, d)
			shiftID := newTestShift(t, d, plan.ID, 5)
			addPerson(t, d, shiftID, "Anna")
			addPerson(t, d, shiftID, "Ben")
			setStatus(t, d, shiftID, "Anna", tt.fromStatus)
			setStatus(t, d, shiftID, "Ben", tt.toStatus)
			fromID := participantIDOf(t, d, shiftID, "Anna")
			toID := participantIDOf(t, d, shiftID, "Ben")

			if err := d.RenamePerson(plan.ID, "Anna", "Ben", true); err != nil {
				t.Fatalf("RenamePerson merge: %v", err)
			}

			want := []string{"Ben|" + tt.wantStatus}
			if got := participantEntries(t, d, shiftID); !reflect.DeepEqual(got, want) {
				t.Fatalf("participants = %v, want %v", got, want)
			}
			survivor := participantIDOf(t, d, shiftID, "Ben")
			wantID := toID
			if tt.wantSurvivor == "from" {
				wantID = fromID
			}
			if survivor != wantID {
				t.Errorf("surviving row ID = %d, want %d (%s)", survivor, wantID, tt.wantSurvivor)
			}
		})
	}
}

// TestPersonMergeData checks the merged person row: the target wins, empty values come from the source,
// and prefers_long_days is kept if either person has it.
func TestPersonMergeData(t *testing.T) {
	d := newTestDB(t)
	plan := newTestPlan(t, d)
	field, err := d.CreatePlanField(plan.ID, NewPlanField{LabelEN: "Mood", Kind: FieldText, EditableBy: EditableParticipant})
	if err != nil {
		t.Fatalf("CreatePlanField: %v", err)
	}
	fieldKey := fmt.Sprint(field.ID)

	upsertPerson(t, d, plan.ID, PlanPersonWrite{
		Name:            "Anna",
		AvailableFrom:   dtPtr(t, "2026-07-01T08:00:00"),
		AvailableUntil:  dtPtr(t, "2026-07-01T18:00:00"),
		TargetMinutes:   intPtr(120),
		PrefersLongDays: true,
		Values:          map[string]any{fieldKey: "happy"},
	})
	upsertPerson(t, d, plan.ID, PlanPersonWrite{
		Name:          "Ben",
		TargetMinutes: intPtr(60),
	})

	if err := d.RenamePerson(plan.ID, "Anna", "Ben", true); err != nil {
		t.Fatalf("RenamePerson merge: %v", err)
	}

	p := mustGetPerson(t, d, plan.ID, "Ben")
	if p.TargetMinutes == nil || *p.TargetMinutes != 60 {
		t.Errorf("TargetMinutes = %v, want 60 (target wins)", p.TargetMinutes)
	}
	if p.AvailableFrom == nil || p.AvailableFrom.String() != "2026-07-01T08:00:00" {
		t.Errorf("AvailableFrom = %v, want source value", p.AvailableFrom)
	}
	if p.AvailableUntil == nil || p.AvailableUntil.String() != "2026-07-01T18:00:00" {
		t.Errorf("AvailableUntil = %v, want source value", p.AvailableUntil)
	}
	if !p.PrefersLongDays {
		t.Errorf("PrefersLongDays = false, want true (either person)")
	}
	if p.Values[fieldKey] != "happy" {
		t.Errorf("Values[%s] = %v, want happy from source", fieldKey, p.Values[fieldKey])
	}
	if p2, err := d.GetPersonByName(plan.ID, "Anna"); err != nil || p2 != nil {
		t.Errorf("source row still exists: %v, %v", p2, err)
	}
}

// TestPersonMergeTargetValueWins checks that a value set on the target is not overwritten by the source.
func TestPersonMergeTargetValueWins(t *testing.T) {
	d := newTestDB(t)
	plan := newTestPlan(t, d)
	field, err := d.CreatePlanField(plan.ID, NewPlanField{LabelEN: "Mood", Kind: FieldText, EditableBy: EditableParticipant})
	if err != nil {
		t.Fatalf("CreatePlanField: %v", err)
	}
	fieldKey := fmt.Sprint(field.ID)
	upsertPerson(t, d, plan.ID, PlanPersonWrite{Name: "Anna", Values: map[string]any{fieldKey: "source"}})
	upsertPerson(t, d, plan.ID, PlanPersonWrite{Name: "Ben", Values: map[string]any{fieldKey: "target"}})

	if err := d.RenamePerson(plan.ID, "Anna", "Ben", true); err != nil {
		t.Fatalf("RenamePerson merge: %v", err)
	}
	if p := mustGetPerson(t, d, plan.ID, "Ben"); p.Values[fieldKey] != "target" {
		t.Errorf("Values[%s] = %v, want target", fieldKey, p.Values[fieldKey])
	}
}

// TestPersonRenameOnlyPersonRow renames or merges people who have a person row but no participations.
func TestPersonRenameOnlyPersonRow(t *testing.T) {
	t.Run("rename", func(t *testing.T) {
		d := newTestDB(t)
		plan := newTestPlan(t, d)
		before := upsertPerson(t, d, plan.ID, PlanPersonWrite{Name: "Anna", TargetMinutes: intPtr(90)})

		if err := d.RenamePerson(plan.ID, "Anna", "Anne", false); err != nil {
			t.Fatalf("RenamePerson: %v", err)
		}
		p := mustGetPerson(t, d, plan.ID, "Anne")
		if p.ID != before.ID || p.DisplayName != "Anne" {
			t.Errorf("person = id %d display %q, want id %d display Anne", p.ID, p.DisplayName, before.ID)
		}
	})

	t.Run("merge into row", func(t *testing.T) {
		d := newTestDB(t)
		plan := newTestPlan(t, d)
		upsertPerson(t, d, plan.ID, PlanPersonWrite{Name: "Anna", TargetMinutes: intPtr(90)})
		target := upsertPerson(t, d, plan.ID, PlanPersonWrite{Name: "Ben"})

		if err := d.RenamePerson(plan.ID, "Anna", "Ben", true); err != nil {
			t.Fatalf("RenamePerson merge: %v", err)
		}
		p := mustGetPerson(t, d, plan.ID, "Ben")
		if p.ID != target.ID {
			t.Errorf("person ID = %d, want target %d", p.ID, target.ID)
		}
		if p.TargetMinutes == nil || *p.TargetMinutes != 90 {
			t.Errorf("TargetMinutes = %v, want 90 from source", p.TargetMinutes)
		}
	})

	t.Run("merge into participations only", func(t *testing.T) {
		d := newTestDB(t)
		plan := newTestPlan(t, d)
		shiftID := newTestShift(t, d, plan.ID, 5)
		upsertPerson(t, d, plan.ID, PlanPersonWrite{Name: "Anna"})
		addPerson(t, d, shiftID, "Ben")

		if err := d.RenamePerson(plan.ID, "Anna", "Ben", true); err != nil {
			t.Fatalf("RenamePerson merge: %v", err)
		}
		if p, err := d.GetPersonByName(plan.ID, "Anna"); err != nil || p != nil {
			t.Errorf("source row still exists: %v, %v", p, err)
		}
		if got := participantEntries(t, d, shiftID); !reflect.DeepEqual(got, []string{"Ben|signed_up"}) {
			t.Errorf("participants = %v", got)
		}
	})
}

// TestPersonMergeKeepsOthers checks that other people and other plans are not touched by a merge.
func TestPersonMergeKeepsOthers(t *testing.T) {
	d := newTestDB(t)
	plan := newTestPlan(t, d)
	other := newTestPlan(t, d)
	shiftID := newTestShift(t, d, plan.ID, 5)
	otherShift := newTestShift(t, d, other.ID, 5)

	addPerson(t, d, shiftID, "Anna")
	addPerson(t, d, shiftID, "Ben")
	addPerson(t, d, shiftID, "Cem")
	upsertPerson(t, d, plan.ID, PlanPersonWrite{Name: "Anna"})
	cem := upsertPerson(t, d, plan.ID, PlanPersonWrite{Name: "Cem", TargetMinutes: intPtr(30)})

	// Same name in another plan: must stay untouched
	addPerson(t, d, otherShift, "Anna")
	otherAnna := upsertPerson(t, d, other.ID, PlanPersonWrite{Name: "Anna", TargetMinutes: intPtr(45)})
	otherBefore := participantEntries(t, d, otherShift)

	if err := d.RenamePerson(plan.ID, "Anna", "Ben", true); err != nil {
		t.Fatalf("RenamePerson merge: %v", err)
	}

	// Anna and Ben share the shift, so their two participations collapse into one
	if got := participantEntries(t, d, shiftID); !reflect.DeepEqual(got, []string{"Ben|signed_up", "Cem|signed_up"}) {
		t.Errorf("shift participants = %v, want [Ben|signed_up Cem|signed_up]", got)
	}
	if got := mustGetPerson(t, d, plan.ID, "Cem"); got.ID != cem.ID || got.TargetMinutes == nil || *got.TargetMinutes != 30 {
		t.Errorf("Cem changed: %+v", got)
	}
	if got := participantEntries(t, d, otherShift); !reflect.DeepEqual(got, otherBefore) {
		t.Errorf("other plan participants changed: %v, want %v", got, otherBefore)
	}
	got := mustGetPerson(t, d, other.ID, "Anna")
	if got.ID != otherAnna.ID || got.TargetMinutes == nil || *got.TargetMinutes != 45 {
		t.Errorf("other plan person changed: %+v", got)
	}
}

// TestPersonRenameKeepsOtherStatuses checks that a rename leaves the status of other people in the shift alone.
func TestPersonRenameKeepsOtherStatuses(t *testing.T) {
	d := newTestDB(t)
	plan := newTestPlan(t, d)
	shift := newTestShift(t, d, plan.ID, 5)
	addPerson(t, d, shift, "Anna")
	addPerson(t, d, shift, "Cem")
	setStatus(t, d, shift, "Cem", StatusAssigned)

	if err := d.RenamePerson(plan.ID, "Anna", "Ben", false); err != nil {
		t.Fatalf("RenamePerson: %v", err)
	}
	if got := participantEntries(t, d, shift); !reflect.DeepEqual(got, []string{"Ben|signed_up", "Cem|assigned"}) {
		t.Errorf("participants = %v", got)
	}
}

// TestPersonUpsertDeleteLookup covers the admin functions for person rows.
func TestPersonUpsertDeleteLookup(t *testing.T) {
	d := newTestDB(t)
	plan := newTestPlan(t, d)
	shiftID := newTestShift(t, d, plan.ID, 5)
	addPerson(t, d, shiftID, "Anna")

	created := upsertPerson(t, d, plan.ID, PlanPersonWrite{Name: "Anna", TargetMinutes: intPtr(120), PrefersLongDays: true})
	if created.DisplayName != "Anna" || created.NameKey != util.PersonKey("Anna") {
		t.Errorf("created = %+v", created)
	}

	// Upsert with the same key replaces all data but keeps the row
	updated := upsertPerson(t, d, plan.ID, PlanPersonWrite{Name: "ANNA"})
	if updated.ID != created.ID {
		t.Errorf("upsert created a new row: ID %d, want %d", updated.ID, created.ID)
	}
	if updated.DisplayName != "ANNA" {
		t.Errorf("DisplayName = %q, want ANNA", updated.DisplayName)
	}
	if updated.TargetMinutes != nil || updated.PrefersLongDays {
		t.Errorf("upsert did not replace data: target %v, long %v", updated.TargetMinutes, updated.PrefersLongDays)
	}

	// Lookup is case-insensitive and works for participants without row
	if p := mustGetPerson(t, d, plan.ID, "anna"); p.ID != created.ID {
		t.Errorf("lookup ID = %d, want %d", p.ID, created.ID)
	}
	people, err := d.ListPeople(plan.ID)
	if err != nil || len(people) != 1 {
		t.Fatalf("ListPeople = %d, %v; want 1", len(people), err)
	}

	// Delete removes only the row, never participations
	if err := d.DeletePerson(plan.ID, "anna"); err != nil {
		t.Fatalf("DeletePerson: %v", err)
	}
	if p, err := d.GetPersonByName(plan.ID, "Anna"); err != nil || p != nil {
		t.Errorf("after delete: %v, %v; want nil", p, err)
	}
	if got := participantEntries(t, d, shiftID); !reflect.DeepEqual(got, []string{"Anna|signed_up"}) {
		t.Errorf("DeletePerson changed participations: %v", got)
	}
	if err := d.DeletePerson(plan.ID, "Anna"); !errors.Is(err, ErrPersonNotFound) {
		t.Errorf("second delete: err = %v, want ErrPersonNotFound", err)
	}
}

// TestPersonRenameAtomic makes the person-row update fail inside a merge and checks that the
// participation renames before it are rolled back.
func TestPersonRenameAtomic(t *testing.T) {
	d := newTestDB(t)
	plan := newTestPlan(t, d)
	shift1 := newTestShift(t, d, plan.ID, 5)
	shift2 := newTestShift(t, d, plan.ID, 5)
	addPerson(t, d, shift1, "Anna")
	addPerson(t, d, shift2, "Anna")
	upsertPerson(t, d, plan.ID, PlanPersonWrite{Name: "Anna"})
	upsertPerson(t, d, plan.ID, PlanPersonWrite{Name: "Ben"})
	addPerson(t, d, shift2, "Cem")

	// Fail only the update of the target row, which happens after the participations were changed
	if _, err := d.Exec(`CREATE TRIGGER fail_merge BEFORE UPDATE ON plan_people
		WHEN NEW.name_key = 'ben' BEGIN SELECT RAISE(ABORT, 'forced failure'); END`); err != nil {
		t.Fatalf("create trigger: %v", err)
	}

	if err := d.RenamePerson(plan.ID, "Anna", "Ben", true); err == nil {
		t.Fatal("RenamePerson: expected error from trigger")
	}

	if got := participantEntries(t, d, shift1); !reflect.DeepEqual(got, []string{"Anna|signed_up"}) {
		t.Errorf("shift1 = %v, want unchanged [Anna|signed_up]", got)
	}
	if got := participantEntries(t, d, shift2); !reflect.DeepEqual(got, []string{"Anna|signed_up", "Cem|signed_up"}) {
		t.Errorf("shift2 = %v, want unchanged", got)
	}
	mustGetPerson(t, d, plan.ID, "Anna")
	mustGetPerson(t, d, plan.ID, "Ben")
}

// intPtr returns a pointer to v.
func intPtr(v int) *int { return &v }

// dtPtr parses a floating shift time and returns a pointer to it.
func dtPtr(t *testing.T, s string) *model.DateTime {
	t.Helper()
	dt := mustDateTime(t, s)
	return &dt
}
