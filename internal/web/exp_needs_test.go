package web

import (
	"net/http"
	"reflect"
	"strconv"
	"testing"

	"github.com/72nd/shifts/internal/model"
)

// expPlan creates a coordination plan with an experience field (three levels).
func expPlan(e *testEnv) (token, pw string, fieldID int64, levels []string) {
	e.t.Helper()
	token, pw = coordPlan(e)
	rec := e.do("POST", "/api/plans/"+token+"/fields", pw, map[string]any{
		"kind": "choice", "label_en": "Experience", "editable_by": "admin",
		"options": []map[string]any{{"en": "low"}, {"en": "mid"}, {"en": "high"}},
	})
	wantStatus(e.t, rec, http.StatusOK)
	var field struct {
		ID      int64 `json:"id"`
		Options []struct {
			ID string `json:"id"`
		} `json:"options"`
	}
	decode(e.t, rec, &field)
	for _, o := range field.Options {
		levels = append(levels, o.ID)
	}
	wantStatus(e.t, e.do("PUT", "/api/plans/"+token, pw, map[string]any{
		"title_en": "Test plan", "title_de": "Testplan",
		"start_date": "2030-06-01", "end_date": "2030-06-03",
		"coordination_enabled": true, "experience_field_id": field.ID, "attendance_mode": "off",
	}), http.StatusOK)
	return token, pw, field.ID, levels
}

func expTypes(e *testEnv, token string) []model.ShiftTypeResponse {
	e.t.Helper()
	rec := e.do("GET", "/api/plans/"+token+"/types", "", nil)
	wantStatus(e.t, rec, http.StatusOK)
	var types []model.ShiftTypeResponse
	decode(e.t, rec, &types)
	return types
}

// expType returns one type; new plans already have example types.
func expType(e *testEnv, token string, id int64) model.ShiftTypeResponse {
	e.t.Helper()
	for _, typ := range expTypes(e, token) {
		if typ.ID == id {
			return typ
		}
	}
	e.t.Fatalf("type %d not found", id)
	return model.ShiftTypeResponse{}
}

func TestExperienceNeedsPerLevel(t *testing.T) {
	e := newTestEnv(t)
	token, pw, fieldID, levels := expPlan(e)
	base := "/api/plans/" + token
	mid, high := levels[1], levels[2]
	need := func(level string, count int) map[string]any { return map[string]any{"level": level, "count": count} }

	typeBody := func(needs ...map[string]any) map[string]any {
		return map[string]any{"title_en": "Bar", "title_de": "Bar", "exp_needs": needs}
	}
	rec := e.do("POST", base+"/types", pw, typeBody(need(high, 1), need(mid, 1), need(levels[0], 0)))
	wantStatus(t, rec, http.StatusOK)
	var created model.ShiftTypeResponse
	decode(t, rec, &created)
	want := model.ExpNeeds{{Level: high, Count: 1}, {Level: mid, Count: 1}}
	if !reflect.DeepEqual(created.ExpNeeds, want) {
		t.Fatalf("type needs %+v, want %+v (count 0 dropped)", created.ExpNeeds, want)
	}
	typePath := base + "/types/" + strconv.FormatInt(created.ID, 10)

	for name, needs := range map[string][]map[string]any{
		"unknown level":  {need("nope", 1)},
		"level twice":    {need(mid, 1), need(mid, 2)},
		"negative count": {need(mid, -1)},
	} {
		if rec := e.do("PUT", typePath, pw, typeBody(needs...)); rec.Code != http.StatusBadRequest {
			t.Errorf("%s: status %d, want 400", name, rec.Code)
		}
	}

	// Omitted needs stay as they are
	wantStatus(t, e.do("PUT", typePath, pw, map[string]any{"title_en": "Bar", "title_de": "Bar"}), http.StatusOK)
	if got := expType(e, token, created.ID).ExpNeeds; !reflect.DeepEqual(got, want) {
		t.Fatalf("after update without needs: %+v", got)
	}

	shift := map[string]any{"type_id": created.ID, "start_time": "2030-06-01T10:00:00", "duration": 60, "required": 2,
		"exp_needs": []map[string]any{need(high, 2), need(mid, 1)}}
	if rec := e.do("POST", base+"/shifts", pw, shift); rec.Code != http.StatusBadRequest {
		t.Fatalf("3 needed people on 2 places: status %d, want 400", rec.Code)
	}
	shift["exp_needs"] = []map[string]any{need(high, 0)}
	wantStatus(t, e.do("POST", base+"/shifts", pw, shift), http.StatusOK)
	override := model.ExpNeeds{{Level: high, Count: 0}}
	if got := expType(e, token, created.ID).Shifts[0].ExpNeeds; !reflect.DeepEqual(got, override) {
		t.Fatalf("shift override %+v, want %+v", got, override)
	}

	// Removing the level "high" removes it from types and shifts
	wantStatus(t, e.do("PUT", base+"/fields/"+strconv.FormatInt(fieldID, 10), pw, map[string]any{
		"kind": "choice", "label_en": "Experience", "editable_by": "admin",
		"options": []map[string]any{{"id": levels[0], "en": "low"}, {"id": mid, "en": "mid"}},
	}), http.StatusOK)
	typ := expType(e, token, created.ID)
	if want := (model.ExpNeeds{{Level: mid, Count: 1}}); !reflect.DeepEqual(typ.ExpNeeds, want) {
		t.Errorf("type needs after removing a level: %+v", typ.ExpNeeds)
	}
	if typ.Shifts[0].ExpNeeds != nil {
		t.Errorf("empty shift override must be null, got %+v", typ.Shifts[0].ExpNeeds)
	}

	// Deleting the field clears everything
	wantStatus(t, e.do("DELETE", base+"/fields/"+strconv.FormatInt(fieldID, 10), pw, nil), http.StatusNoContent)
	if got := expType(e, token, created.ID).ExpNeeds; got == nil || len(got) != 0 {
		t.Errorf("type needs after deleting the field: %#v, want empty list", got)
	}
}
