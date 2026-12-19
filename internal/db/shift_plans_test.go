package db

import (
	"encoding/json"
	"errors"
	"strings"
	"testing"
)

// TestShiftPlanCreateLoadDelete covers the plan life cycle and the cascade on delete.
func TestShiftPlanCreateLoadDelete(t *testing.T) {
	d := newTestDB(t)
	plan := newTestPlan(t, d)

	if plan.Token == "" || plan.AdminPassword == "" {
		t.Fatalf("created plan lacks token or password: %+v", plan)
	}

	loaded, err := d.GetShiftPlanByToken(plan.Token)
	if err != nil {
		t.Fatalf("GetShiftPlanByToken: %v", err)
	}
	if loaded == nil {
		t.Fatal("GetShiftPlanByToken: plan not found")
	}
	if loaded.ID != plan.ID || loaded.TitleEN != "Test plan" {
		t.Fatalf("loaded plan = %+v, want ID %d and title %q", loaded, plan.ID, "Test plan")
	}
	// The admin password hash must never reach the JSON API
	js, err := json.Marshal(loaded)
	if err != nil {
		t.Fatalf("marshal plan: %v", err)
	}
	if strings.Contains(string(js), loaded.AdminPassword) || strings.Contains(string(js), "admin_password") {
		t.Error("plan JSON contains the admin password or hash")
	}

	missing, err := d.GetShiftPlanByToken("does-not-exist")
	if err != nil || missing != nil {
		t.Fatalf("unknown token: plan = %v, err = %v; want nil, nil", missing, err)
	}

	// The example data must exist before the delete, otherwise the cascade check proves nothing
	if n := countRows(t, d, "SELECT COUNT(*) FROM shifts"); n == 0 {
		t.Fatal("new plan has no example shifts")
	}
	newTestShift(t, d, plan.ID, 2)
	if _, err := d.AddParticipant(newTestShift(t, d, plan.ID, 2), "Anna", nil, false); err != nil {
		t.Fatalf("AddParticipant: %v", err)
	}

	if got := countRows(t, d, "PRAGMA foreign_keys"); got != 1 {
		t.Fatalf("foreign_keys pragma = %d, want 1", got)
	}

	if err := d.DeleteShiftPlan(plan.Token, "wrong-password"); !errors.Is(err, ErrInvalidPassword) {
		t.Fatalf("delete with wrong password: err = %v, want ErrInvalidPassword", err)
	}
	if err := d.DeleteShiftPlan(plan.Token, plan.AdminPassword); err != nil {
		t.Fatalf("DeleteShiftPlan: %v", err)
	}

	gone, err := d.GetShiftPlanByToken(plan.Token)
	if err != nil || gone != nil {
		t.Fatalf("after delete: plan = %v, err = %v; want nil, nil", gone, err)
	}
	for _, table := range []string{"shift_plans", "shift_types", "shifts", "participants"} {
		if n := countRows(t, d, "SELECT COUNT(*) FROM "+table); n != 0 {
			t.Errorf("%d rows left in %s after delete", n, table)
		}
	}

	if err := d.DeleteShiftPlan(plan.Token, plan.AdminPassword); !errors.Is(err, ErrNotFound) {
		t.Fatalf("delete of removed plan: err = %v, want ErrNotFound", err)
	}
}

func TestPlanLinks(t *testing.T) {
	d := newTestDB(t)
	plan := newTestPlan(t, d)
	if plan.Links == nil || len(plan.Links) != 0 {
		t.Fatalf("new plan Links = %#v, want empty non-nil", plan.Links)
	}

	update := func(links *[]PlanLink, multilingual bool) *ShiftPlan {
		t.Helper()
		got, err := d.UpdateShiftPlan(plan.Token, NewShiftPlan{
			TitleEN: "Test plan", StartDate: plan.StartDate, EndDate: plan.EndDate,
			IsMultilingual: multilingual, DayBoundaryTime: "04:00", KeepCoordination: true, Links: links,
		})
		if err != nil {
			t.Fatalf("UpdateShiftPlan: %v", err)
		}
		return got
	}

	links := []PlanLink{{"Karte", "Map", "https://example.org/map"}, {"Notruf", "Hotline", "tel:+4930123456"}}
	if got := update(&links, true); len(got.Links) != 2 || got.Links[0] != links[0] || got.Links[1] != links[1] {
		t.Fatalf("update result Links = %+v, want %+v", got.Links, links)
	}
	loaded, _ := d.GetShiftPlanByToken(plan.Token)
	if len(loaded.Links) != 2 || loaded.Links[1].URL != "tel:+4930123456" {
		t.Fatalf("loaded Links = %+v", loaded.Links)
	}

	// nil leaves the links, a single-language update clears the German labels only when links are sent
	if got := update(nil, true); len(got.Links) != 2 {
		t.Fatalf("nil update changed links: %+v", got.Links)
	}
	if got := update(&links, false); got.Links[0].LabelDE != "" || got.Links[0].LabelEN != "Map" {
		t.Fatalf("single-language links = %+v", got.Links)
	}

	// reorder, then empty list deletes
	rev := []PlanLink{links[1], links[0]}
	if got := update(&rev, false); got.Links[0].LabelEN != "Hotline" {
		t.Fatalf("order not kept: %+v", got.Links)
	}
	empty := []PlanLink{}
	if got := update(&empty, false); got.Links == nil || len(got.Links) != 0 {
		t.Fatalf("after clear Links = %#v", got.Links)
	}

	// deleting the plan removes the rows
	update(&links, true)
	if err := d.DeleteShiftPlan(plan.Token, plan.AdminPassword); err != nil {
		t.Fatalf("DeleteShiftPlan: %v", err)
	}
	var n int
	if err := d.rdb.QueryRow(`SELECT COUNT(*) FROM plan_links`).Scan(&n); err != nil || n != 0 {
		t.Fatalf("plan_links rows after delete = %d, err %v", n, err)
	}
}
