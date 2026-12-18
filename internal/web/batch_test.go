package web

import (
	"net/http"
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
