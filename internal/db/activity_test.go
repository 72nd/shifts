package db

import (
	"testing"
	"time"
)

func TestActivityLogFilterAndGroups(t *testing.T) {
	d := newTestDB(t)
	plan := newTestPlan(t, d)
	shift := newTestShift(t, d, plan.ID, 3)

	add := func(planID int64, e ActivityEntry) {
		t.Helper()
		if err := d.AddActivity(planID, []ActivityEntry{e}); err != nil {
			t.Fatalf("AddActivity: %v", err)
		}
	}
	add(plan.ID, ActivityEntry{Actor: "max.k", Action: ActivitySignup, ShiftID: &shift, Name: "Anna", ShiftTitleDE: "Bar"})
	add(plan.ID, ActivityEntry{Actor: "anna.m", Action: ActivitySignup, ShiftID: &shift, Name: "Anna", Self: true})
	add(plan.ID, ActivityEntry{Actor: "lea", AsAdmin: true, Action: ActivityRemove, ShiftID: &shift, Name: "Ben"})
	// one coordination run: two changes and the summary
	add(plan.ID, ActivityEntry{Actor: "lea", AsAdmin: true, Action: ActivityAssigned, ShiftID: &shift, Name: "Cem", GroupID: "g1"})
	add(plan.ID, ActivityEntry{Actor: "lea", AsAdmin: true, Action: ActivityLock, ShiftID: &shift, GroupID: "g1"})
	add(plan.ID, ActivityEntry{Actor: "lea", AsAdmin: true, Action: ActivityCoordination, GroupID: "g1", Count: 2})

	// plan-wide: single changes of the run are folded into the summary
	all, err := d.ListActivity(plan.ID, ActivityFilter{})
	if err != nil {
		t.Fatalf("ListActivity: %v", err)
	}
	if len(all) != 4 {
		t.Fatalf("plan-wide entries = %d, want 4 (3 plain + 1 summary)", len(all))
	}
	if all[0].Action != ActivityCoordination || len(all[0].Children) != 2 {
		t.Errorf("newest = %s with %d children, want coordination with 2", all[0].Action, len(all[0].Children))
	}

	// shift view: single changes, no summary
	perShift, err := d.ListActivity(plan.ID, ActivityFilter{ShiftID: shift})
	if err != nil {
		t.Fatal(err)
	}
	if len(perShift) != 5 {
		t.Errorf("per-shift entries = %d, want 5", len(perShift))
	}
	for _, e := range perShift {
		if e.Action == ActivityCoordination {
			t.Error("per-shift list must not contain the coordination summary")
		}
	}

	// only changes made for others
	others, _ := d.ListActivity(plan.ID, ActivityFilter{OnlyOthers: true})
	for _, e := range others {
		if e.Self {
			t.Errorf("OnlyOthers returned a self entry: %+v", e)
		}
	}
	// kind and search (case-insensitive, wildcards are literal)
	removals, _ := d.ListActivity(plan.ID, ActivityFilter{Kind: "removals"})
	if len(removals) != 1 || removals[0].Name != "Ben" {
		t.Errorf("removals = %+v", removals)
	}
	found, _ := d.ListActivity(plan.ID, ActivityFilter{Query: "ANNA"})
	if len(found) != 2 {
		t.Errorf("search anna = %d entries, want 2", len(found))
	}
	if wild, _ := d.ListActivity(plan.ID, ActivityFilter{Query: "%"}); len(wild) != 0 {
		t.Errorf("search for a literal %% found %d entries", len(wild))
	}
	// paging
	page, _ := d.ListActivity(plan.ID, ActivityFilter{Limit: 2})
	next, _ := d.ListActivity(plan.ID, ActivityFilter{Limit: 2, Before: page[1].ID})
	if len(page) != 2 || len(next) != 2 || next[0].ID >= page[1].ID {
		t.Errorf("paging broken: %d / %d entries", len(page), len(next))
	}
}

func TestActivityLogPurgeAndCascade(t *testing.T) {
	d := newTestDB(t)
	plan := newTestPlan(t, d)
	if err := d.AddActivity(plan.ID, []ActivityEntry{{Actor: "a", Action: ActivityLock}}); err != nil {
		t.Fatal(err)
	}
	since, err := d.ActivityRecordedSince(plan.ID)
	if err != nil || since == nil {
		t.Fatalf("ActivityRecordedSince = %v, %v", since, err)
	}
	if n, _ := d.PurgeActivity(time.Now().Add(-time.Hour)); n != 0 {
		t.Errorf("purged %d fresh entries", n)
	}
	if n, _ := d.PurgeActivity(time.Now().Add(time.Hour)); n != 1 {
		t.Errorf("purged %d entries, want 1", n)
	}
	if since, _ := d.ActivityRecordedSince(plan.ID); since != nil {
		t.Error("log should be empty after purge")
	}

	// the log dies with the plan
	if err := d.AddActivity(plan.ID, []ActivityEntry{{Actor: "a", Action: ActivityLock}}); err != nil {
		t.Fatal(err)
	}
	if _, err := d.Exec(`DELETE FROM shift_plans WHERE id = ?`, plan.ID); err != nil {
		t.Fatal(err)
	}
	var n int
	d.QueryRow(`SELECT COUNT(*) FROM activity_log`).Scan(&n)
	if n != 0 {
		t.Errorf("%d entries left after plan deletion", n)
	}
}
