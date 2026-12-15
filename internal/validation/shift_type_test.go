package validation

import (
	"strings"
	"testing"

	"github.com/72nd/shifts/internal/model"
)

// typeFields is the input shared by the create and update request of a shift type.
type typeFields struct {
	titleDE, titleEN string
	descDE, descEN   string
	locDE, locEN     string
}

func validTypeFields() typeFields {
	return typeFields{titleDE: "Kasse", titleEN: "Cash desk"}
}

var typeCases = []struct {
	name         string
	mod          func(*typeFields)
	multilingual bool
	want         []string
}{
	{"valid multilingual", func(*typeFields) {}, true, nil},
	{"valid single language", func(*typeFields) {}, false, nil},
	{"empty english title", func(f *typeFields) { f.titleEN = "" }, false, []string{"title_en"}},
	{"multilingual without german title", func(f *typeFields) { f.titleDE = "" }, true, []string{"title_de"}},
	{"single language without german title", func(f *typeFields) { f.titleDE = "" }, false, nil},
	{"german title over limit", func(f *typeFields) { f.titleDE = strings.Repeat("a", MaxTitleLength+1) }, false, []string{"title_de"}},
	{"english title at limit", func(f *typeFields) { f.titleEN = strings.Repeat("a", MaxTitleLength) }, false, nil},
	{"description en over limit", func(f *typeFields) { f.descEN = strings.Repeat("a", MaxDescriptionLength+1) }, false, []string{"description_en"}},
	{"description de over limit", func(f *typeFields) { f.descDE = strings.Repeat("a", MaxDescriptionLength+1) }, false, []string{"description_de"}},
	{"location en at limit", func(f *typeFields) { f.locEN = strings.Repeat("a", MaxLocationLength) }, false, nil},
	{"location en over limit", func(f *typeFields) { f.locEN = strings.Repeat("a", MaxLocationLength+1) }, false, []string{"location_en"}},
	{"location de over limit", func(f *typeFields) { f.locDE = strings.Repeat("a", MaxLocationLength+1) }, false, []string{"location_de"}},
	{"optional fields may be empty", func(f *typeFields) { f.descDE, f.descEN, f.locDE, f.locEN = "", "", "", "" }, true, nil},
	{"several errors together", func(f *typeFields) { f.titleEN = ""; f.locEN = strings.Repeat("a", 201) }, false, []string{"title_en", "location_en"}},
}

func typeCreateRequest(f typeFields) *model.CreateShiftTypeRequest {
	return &model.CreateShiftTypeRequest{
		TitleDE: f.titleDE, TitleEN: f.titleEN,
		DescriptionDE: f.descDE, DescriptionEN: f.descEN,
		LocationDE: f.locDE, LocationEN: f.locEN,
	}
}

func typeUpdateRequest(f typeFields) *model.ShiftTypeUpdateRequest {
	return &model.ShiftTypeUpdateRequest{
		TitleDE: f.titleDE, TitleEN: f.titleEN,
		DescriptionDE: f.descDE, DescriptionEN: f.descEN,
		LocationDE: f.locDE, LocationEN: f.locEN,
	}
}

func TestValidateCreateShiftTypeRequest(t *testing.T) {
	for _, c := range typeCases {
		t.Run(c.name, func(t *testing.T) {
			f := validTypeFields()
			c.mod(&f)
			sameFields(t, ValidateCreateShiftTypeRequest(typeCreateRequest(f), c.multilingual), c.want)
		})
	}

	t.Run("sanitised values copied back", func(t *testing.T) {
		f := validTypeFields()
		f.titleDE = "<i>Kasse</i>"
		f.locEN = "<b>Halle 1</b>"
		f.descEN = "<script>x</script>Text"
		req := typeCreateRequest(f)
		if r := ValidateCreateShiftTypeRequest(req, true); r.HasErrors() {
			t.Fatalf("unexpected errors: %+v", r.Errors)
		}
		if req.TitleDE != "Kasse" || req.LocationEN != "Halle 1" || req.DescriptionEN != "Text" {
			t.Errorf("values = %q, %q, %q", req.TitleDE, req.LocationEN, req.DescriptionEN)
		}
	})
}

func TestValidateShiftTypeUpdate(t *testing.T) {
	for _, c := range typeCases {
		t.Run(c.name, func(t *testing.T) {
			f := validTypeFields()
			c.mod(&f)
			sameFields(t, ValidateShiftTypeUpdate(typeUpdateRequest(f), c.multilingual), c.want)
		})
	}

	t.Run("sanitised values copied back", func(t *testing.T) {
		f := validTypeFields()
		f.titleEN = "<i>Cash</i>"
		req := typeUpdateRequest(f)
		if r := ValidateShiftTypeUpdate(req, false); r.HasErrors() {
			t.Fatalf("unexpected errors: %+v", r.Errors)
		}
		if req.TitleEN != "Cash" {
			t.Errorf("TitleEN = %q, want %q", req.TitleEN, "Cash")
		}
	})
}
