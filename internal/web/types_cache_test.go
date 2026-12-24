package web

import (
	"net/http"
	"strings"
	"testing"
)

// The public /types body is cached per plan revision: every change must show up at once.
func TestPublicTypesFollowChanges(t *testing.T) {
	e := newTestEnv(t)
	e.server.realtimeEnabled = true
	token, pw := e.createPlan()
	path := "/api/plans/" + token + "/types"
	get := func() string {
		t.Helper()
		rec := e.do("GET", path, "", nil)
		wantStatus(t, rec, http.StatusOK)
		return rec.Body.String()
	}

	before := get()
	typeID := createType(t, e, token, pw)
	withType := get()
	if withType == before {
		t.Fatal("new shift type is missing in the public types")
	}
	createShift(t, e, token, pw, typeID, "2030-06-01T10:00:00", 2)
	if get() == withType {
		t.Fatal("new shift is missing in the public types")
	}
}

// Declined names must not reach the public through the cache, whatever an admin loaded before.
func TestPublicTypesCacheHidesDeclined(t *testing.T) {
	e := newTestEnv(t)
	e.server.realtimeEnabled = true
	token, pw := e.createPlan()
	typeID := createType(t, e, token, pw)
	createShift(t, e, token, pw, typeID, "2030-06-01T10:00:00", 2)
	plan, err := e.server.db.GetShiftPlanByToken(token)
	if err != nil {
		t.Fatal(err)
	}
	types, err := e.server.db.GetShiftTypesByPlan(plan.ID)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := e.server.db.AddParticipant(types[0].Shifts[0].ID, "Declinia", nil, false); err != nil {
		t.Fatal(err)
	}
	if _, err := e.server.db.Exec(`UPDATE participants SET status = 'declined'`); err != nil {
		t.Fatal(err)
	}
	contains := func(admin string) bool {
		t.Helper()
		rec := e.do("GET", "/api/plans/"+token+"/types", admin, nil)
		wantStatus(t, rec, http.StatusOK)
		return strings.Contains(rec.Body.String(), "Declinia")
	}

	plan.ShowDeclined = true
	body, err := e.server.publicTypes(plan)
	if err != nil || !strings.Contains(string(body), "Declinia") {
		t.Fatalf("plan showing declined: %v %s", err, body)
	}
	// Same revision, other setting: the cached body must not be reused
	plan.ShowDeclined = false
	body, err = e.server.publicTypes(plan)
	if err != nil || strings.Contains(string(body), "Declinia") {
		t.Fatalf("plan hiding declined: %v %s", err, body)
	}
	e.server.hub.Publish(plan.ID, scopePlan)
	plan.ShowDeclined = false
	if _, err := e.server.db.Exec(`UPDATE shift_plans SET show_declined = 0`); err != nil {
		t.Fatal(err)
	}
	if contains(pw) != true {
		t.Error("admin does not see the declined name")
	}
	if contains("") {
		t.Error("public sees the declined name")
	}
}
