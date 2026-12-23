package web

import (
	"net/http"
	"strconv"
	"testing"
)

func TestImportPeopleWithDetails(t *testing.T) {
	e := newTestEnv(t)
	token, pw := e.createPlan()
	path := "/api/plans/" + token + "/people/import"

	rec := e.do("POST", "/api/plans/"+token+"/fields", pw, map[string]any{
		"label_de": "Shirt", "label_en": "Shirt", "kind": "text", "editable_by": "admin",
	})
	wantStatus(t, rec, http.StatusOK)
	var field struct {
		ID int64 `json:"id"`
	}
	decode(t, rec, &field)
	key := strconv.FormatInt(field.ID, 10)

	type counts struct {
		Created, Updated, Skipped int
	}
	run := func(people ...map[string]any) counts {
		rec := e.do("POST", path, pw, map[string]any{"people": people})
		wantStatus(t, rec, http.StatusOK)
		var c counts
		decode(t, rec, &c)
		return c
	}
	type person struct {
		Name          string         `json:"name"`
		TargetMinutes *int           `json:"target_minutes"`
		Values        map[string]any `json:"values"`
	}
	list := func() []person {
		rec := e.do("GET", "/api/plans/"+token+"/people", pw, nil)
		wantStatus(t, rec, http.StatusOK)
		var p []person
		decode(t, rec, &p)
		return p
	}

	got := run(map[string]any{"name": "Anna", "target_minutes": 600, "values": map[string]any{key: "M"}})
	if got != (counts{Created: 1}) {
		t.Fatalf("first import = %+v", got)
	}
	// Omitted values stay, the stored spelling stays, unchanged people are skipped
	got = run(map[string]any{"name": "anna", "values": map[string]any{key: "L"}})
	if got != (counts{Updated: 1}) {
		t.Fatalf("second import = %+v", got)
	}
	p := list()
	if len(p) != 1 || p[0].Name != "Anna" || p[0].TargetMinutes == nil || *p[0].TargetMinutes != 600 || p[0].Values[key] != "L" {
		t.Fatalf("people = %+v", p)
	}
	if got = run(map[string]any{"name": "Anna", "values": map[string]any{key: "L"}}); got != (counts{Skipped: 1}) {
		t.Fatalf("unchanged import = %+v", got)
	}

	// All or nothing
	for name, people := range map[string][]map[string]any{
		"unknown field": {{"name": "Bo"}, {"name": "Cy", "values": map[string]any{"999": "x"}}},
		"duplicate":     {{"name": "Bo"}, {"name": "bo"}},
		"attendance": {{"name": "Bo"}, {"name": "Cy",
			"available_from": "2030-06-02T10:00:00", "available_until": "2030-06-01T10:00:00"}},
		"empty": {},
	} {
		wantStatus(t, e.do("POST", path, pw, map[string]any{"people": people}), http.StatusBadRequest)
		if n := len(list()); n != 1 {
			t.Errorf("%s: %d people after a rejected import", name, n)
		}
	}
	wantStatus(t, e.do("POST", path, "", map[string]any{"people": []any{}}), http.StatusUnauthorized)
}
