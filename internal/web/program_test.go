package web

import (
	"net/http"
	"strings"
	"testing"

	"github.com/72nd/shifts/internal/model"
)

func TestProgramAPI(t *testing.T) {
	e := newTestEnv(t)
	token, pw := e.createPlan()
	base := "/api/plans/" + token

	var types []model.ShiftTypeResponse
	decode(t, e.do("GET", base+"/types", "", nil), &types)
	typeID := types[0].ID

	item := func(title, start string, typeIDs ...int64) map[string]any {
		return map[string]any{"title_en": title, "start_time": start, "duration": 45, "type_ids": typeIDs}
	}
	list := func() []model.ProgramItem {
		t.Helper()
		rec := e.do("GET", base+"/program", "", nil)
		wantStatus(t, rec, http.StatusOK)
		var items []model.ProgramItem
		decode(t, rec, &items)
		return items
	}

	wantStatus(t, e.do("POST", base+"/program/batch", "", map[string]any{"items": []any{}}), http.StatusUnauthorized)

	// One bad item rejects the whole batch and names its position.
	rec := e.do("POST", base+"/program/batch", pw, map[string]any{"items": []any{
		item("Fine", "2030-06-01T10:00", typeID), item("", "2030-06-01T11:00"),
	}})
	wantStatus(t, rec, http.StatusBadRequest)
	if !strings.Contains(rec.Body.String(), "items[1]") {
		t.Errorf("error does not name the item: %q", rec.Body.String())
	}
	rec = e.do("POST", base+"/program/batch", pw, map[string]any{"items": []any{
		item("Fine", "2030-06-01T10:00", typeID), item("Foreign type", "2030-06-01T11:00", typeID+999),
	}})
	wantStatus(t, rec, http.StatusNotFound)
	wantStatus(t, e.do("POST", base+"/program", pw, item("Too late", "2030-07-01T10:00")), http.StatusBadRequest)
	if got := list(); len(got) != 0 {
		t.Fatalf("rejected requests left %d items", len(got))
	}

	rec = e.do("POST", base+"/program/batch", pw, map[string]any{"items": []any{
		item("Rock & <b>Roll</b>", "2030-06-02T20:00", typeID, typeID), item("Opening", "2030-06-01T10:00"),
	}})
	wantStatus(t, rec, http.StatusOK)
	var created model.BatchProgramCreateResponse
	decode(t, rec, &created)
	rock, opening := created.Created[0], created.Created[1]
	if rock.TitleEN != "Rock & Roll" || len(rock.TypeIDs) != 1 || opening.TypeIDs == nil {
		t.Errorf("created = %+v", created.Created)
	}
	if got := list(); len(got) != 2 || got[0].ID != opening.ID {
		t.Fatalf("list not ordered by start: %+v", got)
	}

	// A batch update changes only what it names.
	wantStatus(t, e.do("PUT", base+"/program/batch", pw, map[string]any{"items": []any{
		map[string]any{"id": rock.ID, "duration": 90},
		map[string]any{"id": opening.ID, "type_ids": []int64{typeID}},
	}}), http.StatusOK)
	got := list()
	if got[1].Duration != 90 || got[1].TitleEN != "Rock & Roll" || len(got[1].TypeIDs) != 1 || len(got[0].TypeIDs) != 1 {
		t.Errorf("after patch = %+v", got)
	}

	// A foreign ID is unique in the plan and survives a replace that does not name it.
	wantStatus(t, e.do("PUT", base+"/program/batch", pw, map[string]any{"items": []any{
		map[string]any{"id": rock.ID, "external_id": " hub-1 "},
	}}), http.StatusOK)
	dup := item("Twin", "2030-06-01T12:00")
	dup["external_id"] = "hub-1"
	wantStatus(t, e.do("POST", base+"/program", pw, dup), http.StatusConflict)
	wantStatus(t, e.do("PUT", base+"/program/"+itoa64(rock.ID), pw, item("Rock & Roll", "2030-06-02T20:00", typeID)), http.StatusOK)
	if got := list(); len(got) != 2 || got[1].ExternalID != "hub-1" || got[0].ExternalID != "" {
		t.Errorf("external IDs = %+v", got)
	}

	// The full export carries the program.
	rec = e.do("GET", base+"/export?format=json", pw, nil)
	wantStatus(t, rec, http.StatusOK)
	var export struct {
		Program []model.ProgramItem `json:"program"`
	}
	decode(t, rec, &export)
	if len(export.Program) != 2 {
		t.Errorf("export has %d program items", len(export.Program))
	}

	// Deleting a shift type keeps the items without it.
	wantStatus(t, e.do("DELETE", base+"/types/"+itoa64(typeID), pw, nil), http.StatusOK)
	for _, it := range list() {
		if len(it.TypeIDs) != 0 {
			t.Errorf("item %d still linked to a deleted type", it.ID)
		}
	}

	wantStatus(t, e.do("DELETE", base+"/program/batch", pw, map[string]any{"ids": []int64{rock.ID, 999999}}), http.StatusNotFound)
	wantStatus(t, e.do("DELETE", base+"/program/"+itoa64(rock.ID), pw, nil), http.StatusNoContent)
	if got := list(); len(got) != 1 {
		t.Errorf("after delete: %d items", len(got))
	}
}
