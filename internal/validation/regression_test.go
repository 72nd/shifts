package validation

import (
	"strings"
	"testing"

	"github.com/72nd/shifts/internal/model"
)

// Length limits count characters as the user typed them, not bytes of the HTML-escaped text.
func TestMaxLengthCountsTypedCharacters(t *testing.T) {
	tests := []struct {
		name   string
		value  string
		maxLen int
	}{
		{"ampersand", "a & b", 5},
		{"umlaut", "ä", 1},
		{"angle bracket text", "1 < 2", 5},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			r := NewResult()
			ValidateMaxLength(tt.value, "f", "Field", tt.maxLen, r)
			if r.HasErrors() {
				t.Errorf("ValidateMaxLength(%q, %d) rejected: %s", tt.value, tt.maxLen, r.FirstError())
			}
			r = NewResult()
			ValidateRequiredMaxLength(tt.value, "f", "Field", tt.maxLen, r)
			if r.HasErrors() {
				t.Errorf("ValidateRequiredMaxLength(%q, %d) rejected: %s", tt.value, tt.maxLen, r.FirstError())
			}
		})
	}

	r := NewResult()
	ValidateMaxLength("abcdef", "f", "Field", 5, r)
	if !r.HasErrors() {
		t.Error("a 6 character text must exceed the limit 5")
	}
}

// Whitespace left over after removing tags must not survive.
func TestSanitizeTextTrimsAfterSanitizing(t *testing.T) {
	if got := SanitizeText("<b> </b>Plan"); got != "Plan" {
		t.Errorf("SanitizeText = %q, want %q", got, "Plan")
	}
	if got := SanitizeText("<i>  </i>"); got != "" {
		t.Errorf("SanitizeText of only whitespace in tags = %q, want empty", got)
	}
}

// The German title of a single-language plan is optional but still sanitised and length-checked.
func TestGermanTitleCheckedWithoutMultilingual(t *testing.T) {
	long := strings.Repeat("x", MaxTitleLength+1)
	dirty := "<b>Titel</b>"

	req := func() *model.CreateShiftPlanRequest {
		return &model.CreateShiftPlanRequest{TitleEN: "Plan", StartDate: mustDate(t, "2030-06-01"), EndDate: mustDate(t, "2030-06-02")}
	}

	p := req()
	p.TitleDE = &long
	if r := ValidateCreateShiftPlanRequest(p); !r.HasErrors() {
		t.Error("create: too long title_de accepted")
	}
	p = req()
	p.TitleDE = &dirty
	if r := ValidateCreateShiftPlanRequest(p); r.HasErrors() {
		t.Fatalf("create: unexpected error %s", r.FirstError())
	}
	if *p.TitleDE != "Titel" {
		t.Errorf("create: title_de = %q, want sanitised %q", *p.TitleDE, "Titel")
	}

	u := &model.ShiftPlanUpdateRequest{TitleEN: "Plan", StartDate: mustDate(t, "2030-06-01"), EndDate: mustDate(t, "2030-06-02"), TitleDE: &long}
	if r := ValidateShiftPlanUpdate(u); !r.HasErrors() {
		t.Error("update: too long title_de accepted")
	}
}
