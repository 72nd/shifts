package web

import (
	"net/http"
	"strings"
	"testing"

	"github.com/72nd/shifts/internal/model"
)

func activityAuth() AuthProxyConfig {
	return AuthProxyConfig{Enabled: true, UserHeader: "X-User"}
}

// getActivity reads the activity log as admin.
func getActivity(t *testing.T, e *testEnv, token, pw, query string) model.ActivityResponse {
	t.Helper()
	rec := e.do("GET", "/api/plans/"+token+"/activity"+query, pw, nil)
	wantStatus(t, rec, http.StatusOK)
	var resp model.ActivityResponse
	decode(t, rec, &resp)
	return resp
}

func TestActivityRecordsWhoDidWhat(t *testing.T) {
	e := newTestEnvAuth(t, activityAuth())
	token, pw := e.createPlan()
	typeID := createType(t, e, token, pw)
	shiftID := createShift(t, e, token, pw, typeID, "2030-06-01T10:00:00", -1)
	base := "/api/plans/" + token + "/shifts/" + itoa(shiftID)

	// max signs up Anna, anna signs herself up, max removes Anna, lea (admin) locks and unlocks
	rec := e.doAs("max.k@example.org", "POST", base+"/participants", "", map[string]any{"name": "Anna"})
	wantStatus(t, rec, http.StatusOK)
	var anna model.ParticipantResponse
	decode(t, rec, &anna)
	wantStatus(t, e.doAs("anna@example.org", "POST", base+"/participants", "", map[string]any{"name": "Ben"}), http.StatusOK)
	wantStatus(t, e.doAs("max.k@example.org", "DELETE", base+"/participants/"+itoa(anna.ID), "", nil), http.StatusNoContent)
	wantStatus(t, e.doAs("lea", "POST", base+"/lock", pw, nil), http.StatusNoContent)
	wantStatus(t, e.doAs("lea", "POST", base+"/unlock", pw, nil), http.StatusNoContent)

	got := getActivity(t, e, token, pw, "")
	if len(got.Entries) != 5 || got.RecordedSince == nil {
		t.Fatalf("entries = %d (since %v), want 5", len(got.Entries), got.RecordedSince)
	}
	// newest first: unlock, lock, remove Anna, sign up Ben, sign up Anna
	want := []struct {
		action, actor, name string
		asAdmin, self       bool
	}{
		{"unlock", "lea", "", true, false},
		{"lock", "lea", "", true, false},
		{"remove", "max.k@example.org", "Anna", false, false},
		{"signup", "anna@example.org", "Ben", false, false},
		{"signup", "max.k@example.org", "Anna", false, false},
	}
	for i, w := range want {
		g := got.Entries[i]
		if g.Action != w.action || g.Actor != w.actor || g.Name != w.name || g.AsAdmin != w.asAdmin || g.Self != w.self {
			t.Errorf("entry %d = %+v, want %+v", i, g, w)
		}
		if g.ShiftTitleEN != "Bar" || g.ShiftStart != "2030-06-01T10:00:00" || g.ShiftDeleted {
			t.Errorf("entry %d shift snapshot = %q %q deleted=%v", i, g.ShiftTitleEN, g.ShiftStart, g.ShiftDeleted)
		}
	}
	if got.Entries[2].ActorShort != "max.k" {
		t.Errorf("actor_short = %q, want max.k", got.Entries[2].ActorShort)
	}

	// self: the actor's nickname equals the name
	wantStatus(t, e.doAs("Cem@example.org", "POST", base+"/participants", "", map[string]any{"name": "cem"}), http.StatusOK)
	if latest := getActivity(t, e, token, pw, "").Entries[0]; !latest.Self {
		t.Errorf("sign-up for oneself must be marked self: %+v", latest)
	}
	if others := getActivity(t, e, token, pw, "?others=1"); len(others.Entries) != 5 {
		t.Errorf("others=1 returned %d entries, want 5", len(others.Entries))
	}

	// shift filter, deleting the shift keeps the entries
	if n := len(getActivity(t, e, token, pw, "?shift="+itoa(shiftID)).Entries); n != 6 {
		t.Errorf("shift filter returned %d entries, want 6", n)
	}
	wantStatus(t, e.doAs("lea", "DELETE", base, pw, nil), http.StatusNoContent)
	after := getActivity(t, e, token, pw, "")
	if after.Entries[0].Action != "shift_deleted" || !after.Entries[1].ShiftDeleted {
		t.Errorf("deleted shift not marked: %+v / %+v", after.Entries[0], after.Entries[1])
	}
}

func TestActivityNeedsAdminAndProxy(t *testing.T) {
	e := newTestEnvAuth(t, activityAuth())
	token, pw := e.createPlan()
	wantStatus(t, e.do("GET", "/api/plans/"+token+"/activity", "", nil), http.StatusUnauthorized)
	wantStatus(t, e.do("GET", "/api/plans/"+token+"/activity?kind=bogus", pw, nil), http.StatusBadRequest)
	wantStatus(t, e.do("GET", "/plans/"+token+"/activity", "", nil), http.StatusOK)

	// the public plan data carries no actor
	typeID := createType(t, e, token, pw)
	shiftID := createShift(t, e, token, pw, typeID, "2030-06-01T10:00:00", -1)
	wantStatus(t, e.doAs("secret.user", "POST", participantsPath(token, shiftID), "", map[string]any{"name": "Anna"}), http.StatusOK)
	for _, path := range []string{"/api/plans/" + token + "/types", "/api/plans/" + token, "/api/plans/" + token + "/stats"} {
		if body := e.do("GET", path, "", nil).Body.String(); strings.Contains(body, "secret.user") {
			t.Errorf("%s leaks the actor", path)
		}
	}

	// without the proxy: nothing is recorded, endpoint and page do not exist
	plain := newTestEnv(t)
	ptoken, ppw := plain.createPlan()
	ptype := createType(t, plain, ptoken, ppw)
	pshift := createShift(t, plain, ptoken, ppw, ptype, "2030-06-01T10:00:00", -1)
	wantStatus(t, signUp(plain, ptoken, pshift, "Anna"), http.StatusOK)
	wantStatus(t, plain.do("GET", "/api/plans/"+ptoken+"/activity", ppw, nil), http.StatusNotFound)
	wantStatus(t, plain.do("GET", "/plans/"+ptoken+"/activity", "", nil), http.StatusNotFound)
	var n int
	plain.server.db.QueryRow(`SELECT COUNT(*) FROM activity_log`).Scan(&n)
	if n != 0 {
		t.Errorf("%d entries recorded without auth proxy", n)
	}
}

func TestActivityCoordinationIsGrouped(t *testing.T) {
	e := newTestEnvAuth(t, activityAuth())
	token, pw := e.createPlan()
	setCoordination(e, token, pw, true)
	typeID := createType(t, e, token, pw)
	s1 := createShift(t, e, token, pw, typeID, "2030-06-01T10:00:00", -1)
	s2 := createShift(t, e, token, pw, typeID, "2030-06-01T14:00:00", -1)

	wantStatus(t, e.doAs("lea", "POST", "/api/plans/"+token+"/coordination/apply", pw, map[string]any{
		"ops": []map[string]any{
			{"shift_id": s1, "name": "Anna", "status": "assigned"},
			{"shift_id": s2, "name": "Ben", "status": "declined"},
		},
		"lock": []int64{s1},
	}), http.StatusOK)

	all := getActivity(t, e, token, pw, "")
	if len(all.Entries) != 1 || all.Entries[0].Action != "coordination" || all.Entries[0].Count != 3 || len(all.Entries[0].Children) != 3 {
		t.Fatalf("plan-wide log = %+v", all.Entries)
	}
	if n := len(getActivity(t, e, token, pw, "?shift="+itoa(s1)).Entries); n != 2 {
		t.Errorf("shift 1 has %d entries, want 2 (assigned, lock)", n)
	}
}

func TestActivityAddedByOnlyForAdmins(t *testing.T) {
	e := newTestEnvAuth(t, activityAuth())
	token, pw := e.createPlan()
	typeID := createType(t, e, token, pw)
	shiftID := createShift(t, e, token, pw, typeID, "2030-06-01T10:00:00", -1)

	wantStatus(t, e.doAs("max.k@example.org", "POST", participantsPath(token, shiftID), "", map[string]any{"name": "Anna"}), http.StatusOK)
	wantStatus(t, e.doAs("ben@example.org", "POST", participantsPath(token, shiftID), "", map[string]any{"name": "Ben"}), http.StatusOK)

	addedBy := func(adminPassword string) map[string]string {
		rec := e.do("GET", "/api/plans/"+token+"/types", adminPassword, nil)
		wantStatus(t, rec, http.StatusOK)
		var types []model.ShiftTypeResponse
		decode(t, rec, &types)
		got := map[string]string{}
		for _, st := range types {
			for _, sh := range st.Shifts {
				if sh.ID != shiftID {
					continue
				}
				for _, p := range sh.Participants {
					got[p.Name] = p.AddedBy
				}
			}
		}
		return got
	}
	if got := addedBy(pw); got["Anna"] != "max.k" || got["Ben"] != "" {
		t.Errorf("admin sees added_by %v, want Anna=max.k and Ben (self) empty", got)
	}
	if got := addedBy(""); got["Anna"] != "" {
		t.Errorf("participants must not see added_by: %v", got)
	}
}

func TestActivityPaging(t *testing.T) {
	e := newTestEnvAuth(t, activityAuth())
	token, pw := e.createPlan()
	typeID := createType(t, e, token, pw)
	shiftID := createShift(t, e, token, pw, typeID, "2030-06-01T10:00:00", -1)
	for _, name := range []string{"Anna", "Ben", "Cem"} {
		wantStatus(t, signUp(e, token, shiftID, name), http.StatusOK)
	}
	first := getActivity(t, e, token, pw, "?limit=2")
	if len(first.Entries) != 2 || first.NextBefore == nil {
		t.Fatalf("first page = %d entries, next %v", len(first.Entries), first.NextBefore)
	}
	rest := getActivity(t, e, token, pw, "?limit=2&before="+itoa(*first.NextBefore))
	if len(rest.Entries) != 1 || rest.NextBefore != nil || rest.Entries[0].Name != "Anna" {
		t.Errorf("second page = %+v", rest)
	}
}
