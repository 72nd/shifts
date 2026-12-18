package web

import (
	"net/http"
	"strconv"
	"testing"

	"github.com/72nd/shifts/internal/model"
)

// TestBatchCreateShiftsWithOverrides checks that per-shift overrides survive the batch endpoint
// and that invalid overrides are rejected before anything is created.
func TestBatchCreateShiftsWithOverrides(t *testing.T) {
	e := newTestEnv(t)
	token, pw := e.createPlan()
	typeID := createType(t, e, token, pw)
	path := "/api/plans/" + token + "/shifts/batch"

	rec := e.do("POST", path, pw, map[string]any{"shifts": []map[string]any{
		{"type_id": typeID, "start_time": "2030-06-01T10:00:00", "duration": 60, "required": 2,
			"load_factor": 1.5, "popularity": "popular", "exp_min_count": 0},
		{"type_id": typeID, "start_time": "2030-06-01T12:00:00", "duration": 60, "required": 2},
	}})
	wantStatus(t, rec, http.StatusOK)
	var created model.BatchCreateResponse
	decode(t, rec, &created)
	if len(created.Created) != 2 {
		t.Fatalf("created %d shifts, want 2: %s", len(created.Created), rec.Body.String())
	}
	first, second := created.Created[0], created.Created[1]
	if first.LoadFactor == nil || *first.LoadFactor != 1.5 || first.Popularity == nil || *first.Popularity != "popular" {
		t.Errorf("overrides lost: load_factor=%v popularity=%v", first.LoadFactor, first.Popularity)
	}
	if second.LoadFactor != nil || second.Popularity != nil {
		t.Errorf("shift without overrides got some: %v %v", second.LoadFactor, second.Popularity)
	}

	rec = e.do("POST", path, pw, map[string]any{"shifts": []map[string]any{
		{"type_id": typeID, "start_time": "2030-06-02T10:00:00", "duration": 60, "required": 1, "popularity": "bogus"},
	}})
	wantStatus(t, rec, http.StatusBadRequest)
}

// TestBatchAddParticipants signs people up in one request: locked shifts are open to the admin,
// items that cannot be added fail on their own and do not stop the others.
func TestBatchAddParticipants(t *testing.T) {
	e := newTestEnv(t)
	token, pw := e.createPlan()
	typeID := createType(t, e, token, pw)
	small := createShift(t, e, token, pw, typeID, "2030-06-01T10:00:00", 1)
	locked := createShift(t, e, token, pw, typeID, "2030-06-01T12:00:00", 2)
	wantStatus(t, e.do("POST", "/api/plans/"+token+"/shifts/"+strconv.FormatInt(locked, 10)+"/lock", pw, nil), http.StatusNoContent)

	other := e.createOtherPlanShift()
	path := "/api/plans/" + token + "/participants/batch"
	item := func(shift int64, name string) map[string]any { return map[string]any{"shift_id": shift, "name": name} }
	body := map[string]any{"participants": []map[string]any{
		item(small, "Anna"),  // 0 ok
		item(small, "Ben"),   // 1 full
		item(small, "anna"),  // 2 duplicate (the shift is full too, the duplicate is reported first)
		item(locked, "Cem"),  // 3 ok although locked
		item(other, "Dora"),  // 4 shift of another plan
		item(999999, "Emil"), // 5 unknown shift
	}}

	wantStatus(t, e.do("POST", path, "", body), http.StatusUnauthorized)

	rec := e.do("POST", path, pw, body)
	wantStatus(t, rec, http.StatusOK)
	var resp model.BatchParticipantResponse
	decode(t, rec, &resp)

	if len(resp.Added) != 2 || resp.Added[0].Index != 0 || resp.Added[1].Index != 3 || resp.Added[1].ShiftID != locked {
		t.Fatalf("added = %+v, want items 0 and 3", resp.Added)
	}
	if resp.Added[0].Participant.Name != "Anna" || resp.Added[0].Participant.ID == 0 {
		t.Errorf("participant = %+v", resp.Added[0].Participant)
	}
	want := map[int]string{1: "shift_full", 2: "duplicate_name", 4: "not_found", 5: "not_found"}
	if len(resp.Failed) != len(want) {
		t.Fatalf("failed = %+v, want %v", resp.Failed, want)
	}
	for _, f := range resp.Failed {
		if want[f.Index] != f.Code {
			t.Errorf("item %d: code %q, want %q", f.Index, f.Code, want[f.Index])
		}
	}

	// Invalid requests are rejected as a whole
	wantStatus(t, e.do("POST", path, pw, map[string]any{"participants": []map[string]any{}}), http.StatusBadRequest)
	wantStatus(t, e.do("POST", path, pw, map[string]any{"participants": []map[string]any{item(small, "  ")}}), http.StatusBadRequest)
	wantStatus(t, e.do("POST", path, pw, map[string]any{"participants": []map[string]any{item(0, "Fred")}}), http.StatusBadRequest)
}

// createOtherPlanShift creates a second plan with a shift and returns the shift ID.
func (e *testEnv) createOtherPlanShift() int64 {
	e.t.Helper()
	token, pw := e.createPlan()
	return createShift(e.t, e, token, pw, createType(e.t, e, token, pw), "2030-06-01T10:00:00", 1)
}
