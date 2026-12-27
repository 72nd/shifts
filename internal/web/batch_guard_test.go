package web

import (
	"net/http"
	"testing"
)

// TestBatchUpdateRejectsRequiredBelowExperienceNeeds: like the single edit, a new number of
// places must not be lower than the shift's own experience needs. Nothing is saved then.
func TestBatchUpdateRejectsRequiredBelowExperienceNeeds(t *testing.T) {
	e := newTestEnv(t)
	token, pw, _, levels := expPlan(e)
	typeID := createType(t, e, token, pw)
	plain := createShift(t, e, token, pw, typeID, "2030-06-01T10:00:00", 3)
	needy := createShift(t, e, token, pw, typeID, "2030-06-01T12:00:00", 3)
	wantStatus(t, e.do("PUT", "/api/plans/"+token+"/shifts/"+itoa(needy), pw, map[string]any{
		"type_id": typeID, "start_time": "2030-06-01T12:00:00", "duration": 120, "required": 3,
		"exp_needs": []map[string]any{{"level": levels[0], "count": 2}},
	}), http.StatusNoContent)
	path := "/api/plans/" + token + "/shifts/batch"
	put := func(required int) int {
		rec := e.do("PUT", path, pw, map[string]any{"shifts": []map[string]any{
			{"id": plain, "required": 5},
			{"id": needy, "required": required},
		}})
		return rec.Code
	}

	if code := put(1); code != http.StatusBadRequest {
		t.Fatalf("required 1 with 2 needed: status %d", code)
	}
	if s, _ := e.server.db.GetShiftByID(plain); s == nil || s.Required != 3 {
		t.Errorf("other item was saved: %+v", s)
	}
	if code := put(2); code != http.StatusOK {
		t.Errorf("required 2 with 2 needed: status %d", code)
	}
}

// TestBatchUpdateRejectsPlaceholderWithParticipants: a shift with active participants cannot
// become a placeholder. Declined participations do not count.
func TestBatchUpdateRejectsPlaceholderWithParticipants(t *testing.T) {
	e := newTestEnv(t)
	token, pw := e.createPlan()
	typeID := createType(t, e, token, pw)
	taken := createShift(t, e, token, pw, typeID, "2030-06-01T10:00:00", 2)
	declined := createShift(t, e, token, pw, typeID, "2030-06-01T12:00:00", 2)
	wantStatus(t, signUp(e, token, taken, "Anna"), http.StatusOK)
	wantStatus(t, signUp(e, token, declined, "Ben"), http.StatusOK)
	if _, err := e.server.db.Exec("UPDATE participants SET status = 'declined' WHERE shift_id = ?", declined); err != nil {
		t.Fatal(err)
	}
	path := "/api/plans/" + token + "/shifts/batch"
	item := func(id int64) map[string]any { return map[string]any{"id": id, "required": 0} }

	rec := e.do("PUT", path, pw, map[string]any{"shifts": []any{item(declined), item(taken)}})
	wantStatus(t, rec, http.StatusBadRequest)
	if s, _ := e.server.db.GetShiftByID(declined); s == nil || s.Required != 2 {
		t.Errorf("other item was saved: %+v", s)
	}
	wantStatus(t, e.do("PUT", path, pw, map[string]any{"shifts": []any{item(declined)}}), http.StatusOK)
}

// TestActivityRecordsBatchDelete: deleting in a batch is logged like a single delete.
func TestActivityRecordsBatchDelete(t *testing.T) {
	e := newTestEnvAuth(t, activityAuth())
	token, pw := e.createPlan()
	typeID := createType(t, e, token, pw)
	a := createShift(t, e, token, pw, typeID, "2030-06-01T10:00:00", 1)
	b := createShift(t, e, token, pw, typeID, "2030-06-01T12:00:00", 1)
	path := "/api/plans/" + token + "/shifts/batch"

	// A failed batch records nothing
	wantStatus(t, e.doAs("max", "DELETE", path, pw, map[string]any{"shift_ids": []int64{a, 999999}}), http.StatusOK)
	if got := getActivity(t, e, token, pw, ""); len(got.Entries) != 0 {
		t.Fatalf("failed delete recorded: %+v", got.Entries)
	}

	wantStatus(t, e.doAs("max", "DELETE", path, pw, map[string]any{"shift_ids": []int64{a, b}}), http.StatusOK)
	got := getActivity(t, e, token, pw, "?kind=edits")
	if len(got.Entries) != 2 {
		t.Fatalf("entries = %+v, want 2", got.Entries)
	}
	for _, g := range got.Entries {
		if g.Action != "shift_deleted" || g.Actor != "max" || !g.AsAdmin || g.ShiftTitleEN != "Bar" || g.ShiftStart == "" {
			t.Errorf("entry = %+v", g)
		}
	}
}
