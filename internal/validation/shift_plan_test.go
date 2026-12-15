package validation

import (
	"strings"
	"testing"

	"github.com/72nd/shifts/internal/model"
)

func strPtr(s string) *string { return &s }

// planFields is the input shared by the create and update request of a shift plan.
type planFields struct {
	titleDE      *string
	titleEN      string
	descDE       *string
	descEN       string
	start, end   string
	multilingual bool
	boundary     string
}

func validPlanFields() planFields {
	return planFields{
		titleEN:  "Plan",
		start:    "2026-03-01",
		end:      "2026-03-03",
		boundary: "06:00",
	}
}

// planCases are shared by ValidateCreateShiftPlanRequest and ValidateShiftPlanUpdate.
var planCases = []struct {
	name string
	mod  func(*planFields)
	want []string
}{
	{"valid", func(*planFields) {}, nil},
	{"empty english title", func(p *planFields) { p.titleEN = "" }, []string{"title_en"}},
	{"blank english title", func(p *planFields) { p.titleEN = "   " }, []string{"title_en"}},
	{"english title at limit", func(p *planFields) { p.titleEN = strings.Repeat("a", MaxTitleLength) }, nil},
	{"english title over limit", func(p *planFields) { p.titleEN = strings.Repeat("a", MaxTitleLength+1) }, []string{"title_en"}},
	{"multilingual without german title", func(p *planFields) { p.multilingual = true }, []string{"title_de"}},
	{"multilingual with empty german title", func(p *planFields) { p.multilingual = true; p.titleDE = strPtr("") }, []string{"title_de"}},
	{"multilingual with german title", func(p *planFields) { p.multilingual = true; p.titleDE = strPtr("Plan") }, nil},
	{"single language without german title", func(p *planFields) {}, nil},
	{"description en at limit", func(p *planFields) { p.descEN = strings.Repeat("a", MaxDescriptionLength) }, nil},
	{"description en over limit", func(p *planFields) { p.descEN = strings.Repeat("a", MaxDescriptionLength+1) }, []string{"description_en"}},
	{"description de over limit", func(p *planFields) { p.descDE = strPtr(strings.Repeat("a", MaxDescriptionLength+1)) }, []string{"description_de"}},
	{"empty description de is skipped", func(p *planFields) { p.descDE = strPtr("") }, nil},
	{"missing start date", func(p *planFields) { p.start = "" }, []string{"start_date"}},
	{"missing end date", func(p *planFields) { p.end = "" }, []string{"end_date"}},
	{"end before start", func(p *planFields) { p.start = "2026-03-05"; p.end = "2026-03-01" }, []string{"end_date"}},
	{"single day plan", func(p *planFields) { p.start = "2026-03-01"; p.end = "2026-03-01" }, nil},
	{"boundary 24:00", func(p *planFields) { p.boundary = "24:00" }, []string{"day_boundary_time"}},
	{"boundary without leading zero", func(p *planFields) { p.boundary = "6:00" }, []string{"day_boundary_time"}},
	{"boundary with seconds", func(p *planFields) { p.boundary = "06:00:00" }, []string{"day_boundary_time"}},
	{"empty boundary is allowed", func(p *planFields) { p.boundary = "" }, nil},
	{"several errors together", func(p *planFields) { p.titleEN = ""; p.end = "2026-02-01" }, []string{"title_en", "end_date"}},
}

// planFieldsCreate builds a CreateShiftPlanRequest from the shared fields.
func planFieldsCreate(t *testing.T, p planFields) *model.CreateShiftPlanRequest {
	t.Helper()
	req := &model.CreateShiftPlanRequest{
		TitleDE:         p.titleDE,
		TitleEN:         p.titleEN,
		DescriptionDE:   p.descDE,
		DescriptionEN:   p.descEN,
		IsMultilingual:  p.multilingual,
		DayBoundaryTime: p.boundary,
	}
	if p.start != "" {
		req.StartDate = mustDate(t, p.start)
	}
	if p.end != "" {
		req.EndDate = mustDate(t, p.end)
	}
	return req
}

func planFieldsUpdate(t *testing.T, p planFields) *model.ShiftPlanUpdateRequest {
	t.Helper()
	req := &model.ShiftPlanUpdateRequest{
		TitleDE:         p.titleDE,
		TitleEN:         p.titleEN,
		DescriptionDE:   p.descDE,
		DescriptionEN:   p.descEN,
		IsMultilingual:  p.multilingual,
		DayBoundaryTime: p.boundary,
	}
	if p.start != "" {
		req.StartDate = mustDate(t, p.start)
	}
	if p.end != "" {
		req.EndDate = mustDate(t, p.end)
	}
	return req
}

func TestValidateCreateShiftPlanRequest(t *testing.T) {
	for _, c := range planCases {
		t.Run(c.name, func(t *testing.T) {
			p := validPlanFields()
			c.mod(&p)
			sameFields(t, ValidateCreateShiftPlanRequest(planFieldsCreate(t, p)), c.want)
		})
	}

	t.Run("empty boundary is stored as 00:00", func(t *testing.T) {
		p := validPlanFields()
		p.boundary = ""
		req := planFieldsCreate(t, p)
		ValidateCreateShiftPlanRequest(req)
		if req.DayBoundaryTime != "00:00" {
			t.Errorf("DayBoundaryTime = %q, want %q", req.DayBoundaryTime, "00:00")
		}
	})

	t.Run("time zones", func(t *testing.T) {
		tests := []struct {
			name string
			tz   string
			want []string
		}{
			{"empty means instance default", "", nil},
			{"IANA name", "Europe/Berlin", nil},
			{"UTC", "UTC", nil},
			{"Local is refused", "Local", []string{"time_zone"}},
			{"unknown zone", "Mars/Olympus", []string{"time_zone"}},
		}
		for _, tt := range tests {
			t.Run(tt.name, func(t *testing.T) {
				req := planFieldsCreate(t, validPlanFields())
				req.TimeZone = tt.tz
				sameFields(t, ValidateCreateShiftPlanRequest(req), tt.want)
			})
		}
	})

	t.Run("sanitised titles and descriptions copied back", func(t *testing.T) {
		req := planFieldsCreate(t, validPlanFields())
		req.TitleEN = "<b>Sommerfest</b>"
		req.TitleDE = strPtr("<i>Sommerfest</i>")
		req.IsMultilingual = true
		req.DescriptionEN = "<script>x</script>Text"
		req.DescriptionDE = strPtr("<a href=\"x\">Text</a>")
		if r := ValidateCreateShiftPlanRequest(req); r.HasErrors() {
			t.Fatalf("unexpected errors: %+v", r.Errors)
		}
		if req.TitleEN != "Sommerfest" || *req.TitleDE != "Sommerfest" {
			t.Errorf("titles = %q, %q", req.TitleEN, *req.TitleDE)
		}
		if req.DescriptionEN != "Text" || *req.DescriptionDE != "Text" {
			t.Errorf("descriptions = %q, %q", req.DescriptionEN, *req.DescriptionDE)
		}
	})
}

func TestValidateShiftPlanUpdate(t *testing.T) {
	for _, c := range planCases {
		t.Run(c.name, func(t *testing.T) {
			p := validPlanFields()
			c.mod(&p)
			sameFields(t, ValidateShiftPlanUpdate(planFieldsUpdate(t, p)), c.want)
		})
	}

	t.Run("empty boundary is stored as 00:00", func(t *testing.T) {
		p := validPlanFields()
		p.boundary = ""
		req := planFieldsUpdate(t, p)
		ValidateShiftPlanUpdate(req)
		if req.DayBoundaryTime != "00:00" {
			t.Errorf("DayBoundaryTime = %q, want %q", req.DayBoundaryTime, "00:00")
		}
	})
}
