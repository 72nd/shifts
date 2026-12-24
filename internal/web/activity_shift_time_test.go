package web

import (
	"net/http"
	"testing"
)

func TestActivityRecordsShiftTimeChanges(t *testing.T) {
	e := newTestEnvAuth(t, activityAuth())
	token, pw := e.createPlan()
	typeID := createType(t, e, token, pw)
	shiftID := createShift(t, e, token, pw, typeID, "2030-06-01T10:00:00", -1) // 120 minutes
	single := "/api/plans/" + token + "/shifts/" + itoa(shiftID)
	batch := "/api/plans/" + token + "/shifts/batch"

	put := func(start string, duration int, comment string) {
		t.Helper()
		wantStatus(t, e.doAs("lea", "PUT", single, pw, map[string]any{
			"type_id": typeID, "start_time": start, "duration": duration, "required": -1, "comment_en": comment,
		}), http.StatusNoContent)
	}
	patch := func(item map[string]any) {
		t.Helper()
		item["id"] = shiftID
		wantStatus(t, e.doAs("max", "PUT", batch, pw, map[string]any{"shifts": []any{item}}), http.StatusOK)
	}

	// No change of the time: nothing is recorded
	put("2030-06-01T10:00:00", 120, "new comment")
	patch(map[string]any{"start_time": "2030-06-01T10:00:00", "duration": 120})
	patch(map[string]any{"comment_en": "other"})
	if got := getActivity(t, e, token, pw, ""); len(got.Entries) != 0 {
		t.Fatalf("unchanged time recorded: %+v", got.Entries)
	}

	put("2030-06-01T11:00:00", 120, "")
	patch(map[string]any{"duration": 90})
	patch(map[string]any{"start_time": "2030-06-02T09:15:00"})

	got := getActivity(t, e, token, pw, "?kind=edits")
	want := []struct {
		actor, oldStart, newStart string
		oldDuration, newDuration  int
	}{ // newest first
		{"max", "2030-06-01T11:00:00", "2030-06-02T09:15:00", 90, 90},
		{"max", "2030-06-01T11:00:00", "2030-06-01T11:00:00", 120, 90},
		{"lea", "2030-06-01T10:00:00", "2030-06-01T11:00:00", 120, 120},
	}
	if len(got.Entries) != len(want) {
		t.Fatalf("entries = %+v, want %d", got.Entries, len(want))
	}
	for i, w := range want {
		g := got.Entries[i]
		if g.Action != "shift_time" || g.Actor != w.actor || !g.AsAdmin || g.ShiftID == nil || *g.ShiftID != shiftID ||
			g.OldStart != w.oldStart || g.NewStart != w.newStart || g.OldDuration != w.oldDuration || g.NewDuration != w.newDuration {
			t.Errorf("entry %d = %+v, want %+v", i, g, w)
		}
		if g.ShiftTitleEN != "Bar" || g.ShiftStart != w.newStart {
			t.Errorf("entry %d snapshot = %q %q", i, g.ShiftTitleEN, g.ShiftStart)
		}
	}

	if perShift := getActivity(t, e, token, pw, "?shift="+itoa(shiftID)); len(perShift.Entries) != 3 {
		t.Errorf("per-shift entries = %d, want 3", len(perShift.Entries))
	}
}
