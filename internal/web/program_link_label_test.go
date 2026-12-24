package web

import (
	"net/http"
	"testing"

	"github.com/72nd/shifts/internal/model"
)

func TestProgramLinkLabels(t *testing.T) {
	e := newTestEnv(t)
	token, pw := e.createPlan()
	base := "/api/plans/" + token

	item := func(extra map[string]any) map[string]any {
		m := map[string]any{"title_en": "Talk", "title_de": "Vortrag", "start_time": "2030-06-01T10:00", "duration": 45}
		for k, v := range extra {
			m[k] = v
		}
		return m
	}
	only := func() model.ProgramItem {
		t.Helper()
		var items []model.ProgramItem
		decode(t, e.do("GET", base+"/program", "", nil), &items)
		if len(items) != 1 {
			t.Fatalf("%d items", len(items))
		}
		return items[0]
	}
	const url = "https://example.org/talk"

	// A label needs a link.
	wantStatus(t, e.do("POST", base+"/program", pw, item(map[string]any{"link_label_en": "Slides"})), http.StatusBadRequest)
	wantStatus(t, e.do("POST", base+"/program/batch", pw, map[string]any{"items": []any{
		item(map[string]any{"link_url": url, "link_label_en": "  Q & A ", "link_label_de": "Fragen"}),
	}}), http.StatusOK)
	got := only()
	if got.LinkLabelEN != "Q & A" {
		t.Errorf("after create = %+v", got)
	}
	path := base + "/program/batch"
	wantStatus(t, e.do("PUT", path, pw, map[string]any{"items": []any{map[string]any{"id": got.ID, "duration": 50}}}), http.StatusOK)
	if only().LinkLabelEN != "Q & A" {
		t.Errorf("patch without labels changed them: %+v", only())
	}
	wantStatus(t, e.do("PUT", path, pw, map[string]any{"items": []any{
		map[string]any{"id": got.ID, "link_url": "", "link_label_en": "X"},
	}}), http.StatusBadRequest)
	wantStatus(t, e.do("PUT", path, pw, map[string]any{"items": []any{
		map[string]any{"id": got.ID, "link_label_en": "", "link_label_de": ""},
	}}), http.StatusOK)
	if only().LinkLabelEN != "" || only().LinkLabelDE != "" {
		t.Errorf("after clearing = %+v", only())
	}
	wantStatus(t, e.do("PUT", base+"/program/"+itoa64(got.ID), pw,
		item(map[string]any{"link_url": url, "link_label_en": "Map", "link_label_de": "Plan"})), http.StatusOK)
	if only().LinkLabelEN != "Map" {
		t.Errorf("after replace = %+v", only())
	}
}
