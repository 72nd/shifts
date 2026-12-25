package web

import (
	"net/http"
	"testing"

	"github.com/72nd/shifts/internal/model"
)

func TestProgramSecondLink(t *testing.T) {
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
	const url = "https://example.org/slides"

	// The second link has its own rules.
	wantStatus(t, e.do("POST", base+"/program", pw, item(map[string]any{"link2_label_en": "Slides", "link2_label_de": "Folien"})), http.StatusBadRequest)
	wantStatus(t, e.do("POST", base+"/program", pw, item(map[string]any{"link2_url": "javascript:alert(1)"})), http.StatusBadRequest)

	// It does not need the first one.
	wantStatus(t, e.do("POST", base+"/program/batch", pw, map[string]any{"items": []any{
		item(map[string]any{"link2_url": url, "link2_label_en": "Slides", "link2_label_de": "Folien"}),
	}}), http.StatusOK)
	got := only()
	if got.LinkURL != "" || got.Link2URL != url || got.Link2LabelEN != "Slides" || got.Link2LabelDE != "" {
		t.Fatalf("after create = %+v", got)
	}

	path := base + "/program/batch"
	wantStatus(t, e.do("PUT", path, pw, map[string]any{"items": []any{map[string]any{"id": got.ID, "duration": 50}}}), http.StatusOK)
	if only().Link2URL != url {
		t.Errorf("patch without the link changed it: %+v", only())
	}
	wantStatus(t, e.do("PUT", path, pw, map[string]any{"items": []any{
		map[string]any{"id": got.ID, "link2_url": "", "link2_label_en": "X"},
	}}), http.StatusBadRequest)

	wantStatus(t, e.do("PUT", base+"/program/"+itoa64(got.ID), pw, item(map[string]any{
		"link_url": "https://example.org/talk", "link2_url": "https://example.org/map",
	})), http.StatusOK)
	if got = only(); got.LinkURL == "" || got.Link2URL != "https://example.org/map" || got.Link2LabelEN != "" {
		t.Errorf("after replace = %+v", got)
	}
}
