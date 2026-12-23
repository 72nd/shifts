package web

import (
	"net/http"
	"strconv"
	"testing"
)

// Admin fields marked as visible are returned by the public lookup, but stay read-only for participants.
func TestLookupReturnsVisibleAdminFieldsOnly(t *testing.T) {
	e := newTestEnv(t)
	token, pw := e.createPlan()
	setCoordination(e, token, pw, true)

	create := func(label, editor string, visible bool) (string, bool) {
		rec := e.do("POST", "/api/plans/"+token+"/fields", pw, map[string]any{
			"label_de": label, "label_en": label, "kind": "text",
			"editable_by": editor, "visible_to_participants": visible,
		})
		wantStatus(t, rec, http.StatusOK)
		var f struct {
			ID      int64 `json:"id"`
			Visible bool  `json:"visible_to_participants"`
		}
		decode(t, rec, &f)
		return strconv.FormatInt(f.ID, 10), f.Visible
	}
	shown, shownFlag := create("Shown", "admin", true)
	hidden, _ := create("Hidden", "admin", false)
	_, ownFlag := create("Own", "participant", true)
	if !shownFlag {
		t.Error("admin field lost visible_to_participants")
	}
	if ownFlag {
		t.Error("participant field must not carry visible_to_participants")
	}

	wantStatus(t, e.do("PUT", "/api/plans/"+token+"/people", pw, map[string]any{
		"name": "Anna", "values": map[string]any{shown: "yes", hidden: "secret"},
	}), http.StatusOK)

	lookup := func() map[string]any {
		rec := e.do("GET", "/api/plans/"+token+"/people/lookup?name=anna", "", nil)
		wantStatus(t, rec, http.StatusOK)
		var res struct {
			Values map[string]any `json:"values"`
		}
		decode(t, rec, &res)
		return res.Values
	}
	values := lookup()
	if values[shown] != "yes" {
		t.Errorf("visible value missing: %v", values)
	}
	if _, ok := values[hidden]; ok {
		t.Errorf("hidden value returned: %v", values)
	}

	typeID := createType(t, e, token, pw)
	shiftID := createShift(t, e, token, pw, typeID, "2030-06-01T10:00:00", 3)
	wantStatus(t, e.do("POST", "/api/plans/"+token+"/shifts/"+strconv.FormatInt(shiftID, 10)+"/participants", "", map[string]any{
		"name": "Anna", "person": map[string]any{"values": map[string]any{shown: "changed"}},
	}), http.StatusBadRequest)

	setCoordination(e, token, pw, false)
	if _, ok := lookup()[shown]; ok {
		t.Error("admin value returned with coordination switched off")
	}
}
