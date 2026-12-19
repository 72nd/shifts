package web

import (
	"net/http"
	"testing"

	"github.com/72nd/shifts/internal/model"
)

// shiftLinkOf returns the link fields of one shift as listed by the public types endpoint.
func shiftLinkOf(t *testing.T, e *testEnv, token string, shiftID int64) model.ShiftResponse {
	t.Helper()
	rec := e.do("GET", "/api/plans/"+token+"/types", "", nil)
	wantStatus(t, rec, http.StatusOK)
	var types []model.ShiftTypeResponse
	decode(t, rec, &types)
	for _, st := range types {
		for _, s := range st.Shifts {
			if s.ID == shiftID {
				return s
			}
		}
	}
	t.Fatalf("shift %d not found", shiftID)
	return model.ShiftResponse{}
}

func TestShiftLink(t *testing.T) {
	e := newTestEnv(t)
	token, pw := e.createPlan()
	typeID := createType(t, e, token, pw)
	const url = "https://example.org/rider?a=1&b=2"

	// Create with link and labels: the URL is stored unchanged ("&" is kept).
	rec := e.do("POST", "/api/plans/"+token+"/shifts", pw, map[string]any{
		"type_id": typeID, "start_time": "2030-06-01T10:00:00", "duration": 60, "required": 1,
		"link_url": url, "link_label_de": "Plan", "link_label_en": "Map",
	})
	wantStatus(t, rec, http.StatusOK)
	var created model.ShiftResponse
	decode(t, rec, &created)
	got := shiftLinkOf(t, e, token, created.ID)
	if got.LinkURL != url || got.LinkLabelDE != "Plan" || got.LinkLabelEN != "Map" {
		t.Fatalf("link after create = %q %q %q", got.LinkURL, got.LinkLabelDE, got.LinkLabelEN)
	}

	// Invalid links and label rules are rejected.
	bad := []map[string]any{
		{"link_url": "javascript:alert(1)"},
		{"link_url": "ftp://example.org/x"},
		{"link_url": "https://"},
		{"link_url": "https://example.org/a b"},
		{"link_label_de": "Plan", "link_label_en": "Map"},            // label without link
		{"link_url": "https://example.org", "link_label_de": "Plan"}, // only one language
	}
	for _, extra := range bad {
		body := map[string]any{"type_id": typeID, "start_time": "2030-06-01T10:00:00", "duration": 60, "required": 1}
		for k, v := range extra {
			body[k] = v
		}
		wantStatus(t, e.do("POST", "/api/plans/"+token+"/shifts", pw, body), http.StatusBadRequest)
	}

	// Update through the single endpoint replaces the link; omitting it clears it.
	wantStatus(t, e.do("PUT", "/api/plans/"+token+"/shifts/"+itoa(created.ID), pw, map[string]any{
		"type_id": typeID, "start_time": "2030-06-01T10:00:00", "duration": 60, "required": 1,
		"link_url": "http://example.org/",
	}), http.StatusNoContent)
	got = shiftLinkOf(t, e, token, created.ID)
	if got.LinkURL != "http://example.org/" || got.LinkLabelDE != "" || got.LinkLabelEN != "" {
		t.Fatalf("link after update = %q %q %q", got.LinkURL, got.LinkLabelDE, got.LinkLabelEN)
	}

	// Batch update sets and clears the fields.
	wantStatus(t, e.do("PUT", "/api/plans/"+token+"/shifts/batch", pw, map[string]any{
		"shifts": []map[string]any{{"id": created.ID, "link_url": url, "link_label_de": "A", "link_label_en": "B"}},
	}), http.StatusOK)
	got = shiftLinkOf(t, e, token, created.ID)
	if got.LinkURL != url || got.LinkLabelDE != "A" || got.LinkLabelEN != "B" {
		t.Fatalf("link after batch update = %q %q %q", got.LinkURL, got.LinkLabelDE, got.LinkLabelEN)
	}
	wantStatus(t, e.do("PUT", "/api/plans/"+token+"/shifts/batch", pw, map[string]any{
		"shifts": []map[string]any{{"id": created.ID, "link_url": "", "link_label_de": "", "link_label_en": ""}},
	}), http.StatusOK)
	got = shiftLinkOf(t, e, token, created.ID)
	if got.LinkURL != "" || got.LinkLabelDE != "" || got.LinkLabelEN != "" {
		t.Fatalf("link after clearing = %q %q %q", got.LinkURL, got.LinkLabelDE, got.LinkLabelEN)
	}
}
