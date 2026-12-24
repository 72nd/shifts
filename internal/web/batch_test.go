package web

import (
	"net/http"
	"reflect"
	"strconv"
	"testing"

	"github.com/72nd/shifts/internal/db"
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

// TestBatchUpdateShiftTimesKeepsTheRest moves and resizes a shift with only start_time and duration:
// comment, link, overrides, sign-ups and lock stay as they are.
func TestBatchUpdateShiftTimesKeepsTheRest(t *testing.T) {
	e := newTestEnv(t)
	token, pw := e.createPlan()
	typeID := createType(t, e, token, pw)
	path := "/api/plans/" + token + "/shifts/batch"

	rec := e.do("POST", "/api/plans/"+token+"/shifts", pw, map[string]any{
		"type_id": typeID, "start_time": "2030-06-01T10:00:00", "duration": 60, "required": 3,
		"comment_de": "Hallo", "comment_en": "Hello", "link_url": "https://example.org",
		"link_label_de": "Mehr", "link_label_en": "More", "load_factor": 1.5, "popularity": "popular", "exp_min_count": 0,
	})
	wantStatus(t, rec, http.StatusOK)
	var created model.ShiftResponse
	decode(t, rec, &created)
	base := "/api/plans/" + token + "/shifts/" + strconv.FormatInt(created.ID, 10)
	wantStatus(t, signUp(e, token, created.ID, "Anna"), http.StatusOK)
	wantStatus(t, e.do("POST", base+"/lock", pw, nil), http.StatusNoContent)

	read := func() db.Shift {
		t.Helper()
		s, err := e.server.db.GetShiftByID(created.ID)
		if err != nil || s == nil {
			t.Fatalf("read shift: %v", err)
		}
		return *s
	}
	want := read()

	rec = e.do("PUT", path, pw, map[string]any{"shifts": []map[string]any{
		{"id": created.ID, "start_time": "2030-06-02T11:30:00", "duration": 105},
	}})
	wantStatus(t, rec, http.StatusOK)
	got := read()
	if got.StartTime.String() != "2030-06-02T11:30:00" || got.Duration != 105 {
		t.Errorf("time = %s %d", got.StartTime, got.Duration)
	}
	want.StartTime, want.Duration = got.StartTime, got.Duration
	if !reflect.DeepEqual(got, want) {
		t.Errorf("shift changed:\n got %+v\nwant %+v", got, want)
	}

	// Outside the plan: rejected as a whole
	wantStatus(t, e.do("PUT", path, pw, map[string]any{"shifts": []map[string]any{
		{"id": created.ID, "start_time": "2040-01-01T10:00:00", "duration": 60},
	}}), http.StatusBadRequest)

	// Deleted shift: reported as not_found
	wantStatus(t, e.do("DELETE", base, pw, nil), http.StatusNoContent)
	rec = e.do("PUT", path, pw, map[string]any{"shifts": []map[string]any{{"id": created.ID, "duration": 60}}})
	wantStatus(t, rec, http.StatusOK)
	var resp struct {
		Failed []model.BatchItemError `json:"failed"`
	}
	decode(t, rec, &resp)
	if len(resp.Failed) != 1 || resp.Failed[0].Code != "not_found" {
		t.Errorf("deleted shift: %s", rec.Body.String())
	}
}
