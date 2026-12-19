package validation

import (
	"strings"
	"testing"

	"github.com/72nd/shifts/internal/model"
)

func TestValidatePlanLinkURL(t *testing.T) {
	tests := []struct {
		url string
		ok  bool
	}{
		{"https://example.org/a?x=1&y=2", true},
		{"http://example.org", true},
		{"mailto:hilfe@example.org", true},
		{"mailto:hilfe@example.org?subject=Hallo", true},
		{"tel:+4930123456", true},
		{"tel:030-123(45).6", true},
		{"tel:030-123 456", false},
		{"mailto:", false},
		{"mailto:a@b@c", false},
		{"mailto://x", false},
		{"tel:abc", false},
		{"tel:+49+30", false},
		{"tel:12", false},
		{"javascript:alert(1)", false},
		{"data:text/html,x", false},
		{"ftp://example.org/x", false},
		{"//example.org", false},
		{"/relative", false},
		{"https://", false},
		{"https://example.org/a b", false},
		{"https://example.org/" + strings.Repeat("a", MaxLinkURLLength), false},
		{"", false},
	}
	for _, c := range tests {
		r := NewResult()
		validatePlanLinkURL(c.url, "url", r)
		if r.HasErrors() == c.ok {
			t.Errorf("%q: ok = %v, want %v (%+v)", c.url, !r.HasErrors(), c.ok, r.Errors)
		}
	}
}

func TestValidatePlanLinks(t *testing.T) {
	link := func(de, en, u string) model.PlanLink { return model.PlanLink{LabelDE: de, LabelEN: en, URL: u} }

	t.Run("counts", func(t *testing.T) {
		for n, wantErr := range map[int]bool{0: false, 1: false, 8: false, 9: true} {
			links := make([]model.PlanLink, n)
			for i := range links {
				links[i] = link("", "Map", "https://example.org")
			}
			r := NewResult()
			validatePlanLinks(links, false, r)
			if r.HasErrors() != wantErr {
				t.Errorf("%d links: errors = %v, want %v", n, r.HasErrors(), wantErr)
			}
		}
	})

	t.Run("labels", func(t *testing.T) {
		r := NewResult()
		validatePlanLinks([]model.PlanLink{link("", "", "https://example.org")}, false, r)
		sameFields(t, r, []string{"links[0].label_en"})

		r = NewResult()
		validatePlanLinks([]model.PlanLink{link("", "Map", "https://example.org")}, true, r)
		sameFields(t, r, []string{"links[0].label_de"})

		r = NewResult()
		validatePlanLinks([]model.PlanLink{link("Karte", strings.Repeat("a", MaxLinkLabelLength+1), "https://example.org")}, true, r)
		sameFields(t, r, []string{"links[0].label_en"})
	})

	t.Run("sanitising", func(t *testing.T) {
		links := []model.PlanLink{link("Karte", " <b>Map</b> & Plan ", "  https://example.org/q?a=1&b=2 ")}
		r := NewResult()
		validatePlanLinks(links, false, r)
		if r.HasErrors() {
			t.Fatalf("unexpected errors: %+v", r.Errors)
		}
		if links[0].LabelEN != "Map & Plan" || links[0].LabelDE != "" || links[0].URL != "https://example.org/q?a=1&b=2" {
			t.Errorf("sanitised link = %+v", links[0])
		}
	})
}
