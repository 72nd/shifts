package validation

import (
	"encoding/json"
	"reflect"
	"strings"
	"testing"

	"github.com/72nd/shifts/internal/db"
	"github.com/72nd/shifts/internal/model"
)

func mustDT(t *testing.T, s string) model.DateTime {
	t.Helper()
	v, err := model.ParseDateTime(s)
	if err != nil {
		t.Fatalf("ParseDateTime(%q): %v", s, err)
	}
	return v
}

func mustDate(t *testing.T, s string) model.Date {
	t.Helper()
	v, err := model.ParseDate(s)
	if err != nil {
		t.Fatalf("ParseDate(%q): %v", s, err)
	}
	return v
}

// fieldsOf returns the field names of all errors in order.
func fieldsOf(r *Result) []string {
	var out []string
	for _, e := range r.Errors {
		out = append(out, e.Field)
	}
	return out
}

// sameFields compares the error fields of r with want (nil and empty are equal).
func sameFields(t *testing.T, r *Result, want []string) {
	t.Helper()
	got := fieldsOf(r)
	if len(got) == 0 && len(want) == 0 {
		return
	}
	if !reflect.DeepEqual(got, want) {
		t.Errorf("error fields = %v, want %v (errors %+v)", got, want, r.Errors)
	}
}

// shiftCase is one input for both ValidateNewShift and ValidateShiftUpdate.
type shiftCase struct {
	name     string
	typeID   int64
	duration int
	required int
	commentD string
	commentE string
	want     []string
}

func validShiftCase() shiftCase {
	return shiftCase{name: "valid", typeID: 1, duration: 60, required: 2}
}

// shiftCases covers the fields shared by creation and update. The start time is fixed
// to a valid value here and tested separately.
var shiftCases = []shiftCase{
	func() shiftCase { c := validShiftCase(); c.name = "valid"; return c }(),
	func() shiftCase { c := validShiftCase(); c.name = "unlimited required"; c.required = -1; return c }(),
	func() shiftCase {
		c := validShiftCase()
		c.name = "type id zero"
		c.typeID = 0
		c.want = []string{"type_id"}
		return c
	}(),
	func() shiftCase {
		c := validShiftCase()
		c.name = "type id negative"
		c.typeID = -4
		c.want = []string{"type_id"}
		return c
	}(),
	func() shiftCase {
		c := validShiftCase()
		c.name = "duration zero"
		c.duration = 0
		c.want = []string{"duration"}
		return c
	}(),
	func() shiftCase {
		c := validShiftCase()
		c.name = "duration negative"
		c.duration = -5
		c.want = []string{"duration"}
		return c
	}(),
	func() shiftCase {
		c := validShiftCase()
		c.name = "duration exactly 31 days"
		c.duration = MaxShiftDuration
		return c
	}(),
	func() shiftCase {
		c := validShiftCase()
		c.name = "duration over 31 days"
		c.duration = MaxShiftDuration + 1
		c.want = []string{"duration"}
		return c
	}(),
	func() shiftCase {
		c := validShiftCase()
		c.name = "required missing"
		c.required = model.RequiredMissing
		c.want = []string{"required"}
		return c
	}(),
	func() shiftCase {
		c := validShiftCase()
		c.name = "required below -1"
		c.required = -2
		c.want = []string{"required"}
		return c
	}(),
	func() shiftCase { c := validShiftCase(); c.name = "required one"; c.required = 1; return c }(),
	func() shiftCase { c := validShiftCase(); c.name = "required max"; c.required = MaxRequired; return c }(),
	func() shiftCase {
		c := validShiftCase()
		c.name = "required over max"
		c.required = MaxRequired + 1
		c.want = []string{"required"}
		return c
	}(),
	func() shiftCase {
		c := validShiftCase()
		c.name = "comment de at limit"
		c.commentD = strings.Repeat("a", MaxCommentLength)
		return c
	}(),
	func() shiftCase {
		c := validShiftCase()
		c.name = "comment de over limit"
		c.commentD = strings.Repeat("a", MaxCommentLength+1)
		c.want = []string{"comment_de"}
		return c
	}(),
	func() shiftCase {
		c := validShiftCase()
		c.name = "comment en over limit"
		c.commentE = strings.Repeat("a", MaxCommentLength+1)
		c.want = []string{"comment_en"}
		return c
	}(),
	func() shiftCase {
		c := validShiftCase()
		c.name = "several errors reported together"
		c.typeID = 0
		c.duration = 0
		c.want = []string{"type_id", "duration"}
		return c
	}(),
}

func TestValidateNewShift(t *testing.T) {
	start := mustDT(t, "2026-03-01T09:00")
	for _, c := range shiftCases {
		t.Run(c.name, func(t *testing.T) {
			s := &db.NewShift{
				TypeID: c.typeID, StartTime: start, Duration: c.duration, Required: c.required,
				CommentDE: c.commentD, CommentEN: c.commentE,
			}
			sameFields(t, ValidateNewShift(s), c.want)
		})
	}

	t.Run("zero start time is required", func(t *testing.T) {
		s := &db.NewShift{TypeID: 1, Duration: 60, Required: 1}
		sameFields(t, ValidateNewShift(s), []string{"start_time"})
	})

	t.Run("comments are sanitised in place", func(t *testing.T) {
		s := &db.NewShift{TypeID: 1, StartTime: start, Duration: 60, Required: 1,
			CommentDE: "<script>x</script><b>Hallo</b>", CommentEN: "  Hi  "}
		r := ValidateNewShift(s)
		if r.HasErrors() {
			t.Fatalf("unexpected errors: %+v", r.Errors)
		}
		if s.CommentDE != "Hallo" || s.CommentEN != "Hi" {
			t.Errorf("comments = %q, %q; want %q, %q", s.CommentDE, s.CommentEN, "Hallo", "Hi")
		}
	})
}

func TestValidateShiftUpdate(t *testing.T) {
	start := mustDT(t, "2026-03-01T09:00")
	for _, c := range shiftCases {
		t.Run(c.name, func(t *testing.T) {
			s := &model.ShiftUpdateRequest{
				TypeID: c.typeID, StartTime: start, Duration: c.duration, Required: c.required,
				CommentDE: c.commentD, CommentEN: c.commentE,
			}
			sameFields(t, ValidateShiftUpdate(s), c.want)
		})
	}

	t.Run("zero start time is required", func(t *testing.T) {
		s := &model.ShiftUpdateRequest{TypeID: 1, Duration: 60, Required: 1}
		sameFields(t, ValidateShiftUpdate(s), []string{"start_time"})
	})

	t.Run("comments are sanitised in place", func(t *testing.T) {
		s := &model.ShiftUpdateRequest{TypeID: 1, StartTime: start, Duration: 60, Required: 1,
			CommentDE: "<b>Neu</b>", CommentEN: ""}
		if r := ValidateShiftUpdate(s); r.HasErrors() {
			t.Fatalf("unexpected errors: %+v", r.Errors)
		}
		if s.CommentDE != "Neu" {
			t.Errorf("CommentDE = %q, want %q", s.CommentDE, "Neu")
		}
	})
}

// A start time with an offset or "Z" never reaches validation: the JSON decoding of
// model.DateTime rejects it first. These cases are the input of the API.
func TestStartTimeWithOffsetIsRejectedByDecoding(t *testing.T) {
	tests := []struct {
		name string
		in   string
	}{
		{"Z suffix", `"2026-03-01T09:00:00Z"`},
		{"short Z suffix", `"2026-03-01T09:00Z"`},
		{"positive offset", `"2026-03-01T09:00:00+01:00"`},
		{"negative offset", `"2026-03-01T09:00-05:00"`},
		{"fractional seconds", `"2026-03-01T09:00:00.5"`},
		{"date only", `"2026-03-01"`},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			var s model.ShiftCreateRequest
			err := json.Unmarshal([]byte(`{"type_id":1,"start_time":`+tt.in+`,"duration":60,"required":1}`), &s)
			if err == nil {
				t.Errorf("decoding %s succeeded, want error", tt.in)
			}
		})
	}

	t.Run("local time without offset is accepted", func(t *testing.T) {
		var s model.ShiftCreateRequest
		if err := json.Unmarshal([]byte(`{"type_id":1,"start_time":"2026-03-01T09:00","duration":60,"required":1}`), &s); err != nil {
			t.Fatalf("decoding failed: %v", err)
		}
		if s.StartTime.String() != "2026-03-01T09:00:00" {
			t.Errorf("StartTime = %s", s.StartTime.String())
		}
	})
}

func TestShiftInPlanDates(t *testing.T) {
	planStart := mustDate(t, "2026-03-01")
	planEnd := mustDate(t, "2026-03-03")

	tests := []struct {
		name     string
		start    string
		boundary string
		wantErr  bool
	}{
		{"on the boundary belongs to the day", "2026-03-01T06:00", "06:00", false},
		{"before boundary belongs to previous day", "2026-03-01T05:59", "06:00", true},
		{"midnight before boundary is previous day", "2026-03-01T00:00", "06:00", true},
		{"night shift on last day is fine", "2026-03-04T05:59", "06:00", false},
		{"first time of day after last day", "2026-03-04T06:00", "06:00", true},
		{"late evening of last day", "2026-03-03T23:30", "06:00", false},
		{"last minute before plan start", "2026-02-28T23:59", "00:00", true},
		{"empty boundary means midnight", "2026-03-01T00:00", "", false},
		{"empty boundary, previous day", "2026-02-28T23:59", "", true},
		{"invalid boundary falls back to midnight", "2026-03-01T00:30", "25:00", false},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			start := mustDT(t, tt.start)
			s := &db.NewShift{TypeID: 1, StartTime: start, Duration: 60, Required: 1}
			r := ValidateNewShiftWithPlanDates(s, planStart, planEnd, tt.boundary)
			if got := r.HasErrors(); got != tt.wantErr {
				t.Errorf("NewShift HasErrors() = %v, want %v (errors %+v)", got, tt.wantErr, r.Errors)
			}
			if tt.wantErr {
				sameFields(t, r, []string{"start_time"})
				if r.Errors[0].Code != CodeInvalidValue {
					t.Errorf("code = %q, want %q", r.Errors[0].Code, CodeInvalidValue)
				}
			}

			u := &model.ShiftUpdateRequest{TypeID: 1, StartTime: start, Duration: 60, Required: 1}
			ru := ValidateShiftUpdateWithPlanDates(u, planStart, planEnd, tt.boundary)
			if got := ru.HasErrors(); got != tt.wantErr {
				t.Errorf("update HasErrors() = %v, want %v", got, tt.wantErr)
			}
		})
	}

	t.Run("zero plan start skips the range check", func(t *testing.T) {
		s := &db.NewShift{TypeID: 1, StartTime: mustDT(t, "1999-01-01T10:00"), Duration: 60, Required: 1}
		if r := ValidateNewShiftWithPlanDates(s, model.Date{}, planEnd, "00:00"); r.HasErrors() {
			t.Errorf("unexpected errors: %+v", r.Errors)
		}
	})

	t.Run("range errors come next to field errors", func(t *testing.T) {
		s := &db.NewShift{TypeID: 0, StartTime: mustDT(t, "2026-04-01T10:00"), Duration: 60, Required: 1}
		sameFields(t, ValidateNewShiftWithPlanDates(s, planStart, planEnd, "00:00"), []string{"type_id", "start_time"})
	})
}

func TestBatchShiftCreate(t *testing.T) {
	plain := func(n int) []model.ShiftCreateRequest {
		out := make([]model.ShiftCreateRequest, n)
		for i := range out {
			out[i] = model.ShiftCreateRequest{TypeID: 1, StartTime: mustDT(t, "2026-03-01T09:00"), Duration: 60, Required: 1}
		}
		return out
	}

	t.Run("empty array", func(t *testing.T) {
		sameFields(t, ValidateBatchShiftCreateRequest(&model.BatchShiftCreateRequest{}), []string{"shifts"})
	})
	t.Run("exactly 100 items", func(t *testing.T) {
		if r := ValidateBatchShiftCreateRequest(&model.BatchShiftCreateRequest{Shifts: plain(100)}); r.HasErrors() {
			t.Errorf("unexpected errors: %+v", r.Errors)
		}
	})
	t.Run("101 items", func(t *testing.T) {
		r := ValidateBatchShiftCreateRequest(&model.BatchShiftCreateRequest{Shifts: plain(101)})
		sameFields(t, r, []string{"shifts"})
		if r.Errors[0].Code != CodeInvalidValue {
			t.Errorf("code = %q, want %q", r.Errors[0].Code, CodeInvalidValue)
		}
	})
	t.Run("item error gets index prefix", func(t *testing.T) {
		items := plain(3)
		items[1].TypeID = 0
		sameFields(t, ValidateBatchShiftCreateRequest(&model.BatchShiftCreateRequest{Shifts: items}), []string{"shifts[1].type_id"})
	})
	t.Run("comment too long gets index prefix", func(t *testing.T) {
		items := plain(3)
		items[2].CommentEN = strings.Repeat("x", MaxCommentLength+1)
		sameFields(t, ValidateBatchShiftCreateRequest(&model.BatchShiftCreateRequest{Shifts: items}), []string{"shifts[2].comment_en"})
	})
	t.Run("sanitised comments copied back", func(t *testing.T) {
		items := plain(1)
		items[0].CommentDE = "<b>Hallo</b>"
		req := &model.BatchShiftCreateRequest{Shifts: items}
		if r := ValidateBatchShiftCreateRequest(req); r.HasErrors() {
			t.Fatalf("unexpected errors: %+v", r.Errors)
		}
		if req.Shifts[0].CommentDE != "Hallo" {
			t.Errorf("CommentDE = %q, want %q", req.Shifts[0].CommentDE, "Hallo")
		}
	})
	t.Run("with plan dates prefixes range error", func(t *testing.T) {
		items := plain(2)
		items[0].StartTime = mustDT(t, "2026-05-01T09:00")
		req := &model.BatchShiftCreateRequest{Shifts: items}
		r := ValidateBatchShiftCreateRequestWithPlanDates(req, mustDate(t, "2026-03-01"), mustDate(t, "2026-03-03"), "00:00")
		sameFields(t, r, []string{"shifts[0].start_time"})
	})
	t.Run("with plan dates, empty array", func(t *testing.T) {
		r := ValidateBatchShiftCreateRequestWithPlanDates(&model.BatchShiftCreateRequest{}, model.Date{}, model.Date{}, "00:00")
		sameFields(t, r, []string{"shifts"})
	})
}

func TestBatchShiftUpdate(t *testing.T) {
	ptrInt := func(v int) *int { return &v }
	ptrInt64 := func(v int64) *int64 { return &v }
	ptrStr := func(v string) *string { return &v }
	zeroTime := model.DateTime{}

	tests := []struct {
		name string
		item model.BatchShiftUpdateItem
		want []string
	}{
		{"only id", model.BatchShiftUpdateItem{ID: 5}, nil},
		{"id zero", model.BatchShiftUpdateItem{ID: 0}, []string{"shifts[0].id"}},
		{"type id zero", model.BatchShiftUpdateItem{ID: 5, TypeID: ptrInt64(0)}, []string{"shifts[0].type_id"}},
		{"zero start time", model.BatchShiftUpdateItem{ID: 5, StartTime: &zeroTime}, []string{"shifts[0].start_time"}},
		{"duration zero", model.BatchShiftUpdateItem{ID: 5, Duration: ptrInt(0)}, []string{"shifts[0].duration"}},
		{"duration max", model.BatchShiftUpdateItem{ID: 5, Duration: ptrInt(MaxShiftDuration)}, nil},
		{"duration over max", model.BatchShiftUpdateItem{ID: 5, Duration: ptrInt(MaxShiftDuration + 1)}, []string{"shifts[0].duration"}},
		{"required zero is a placeholder", model.BatchShiftUpdateItem{ID: 5, Required: ptrInt(0)}, nil},
		{"required unlimited", model.BatchShiftUpdateItem{ID: 5, Required: ptrInt(-1)}, nil},
		{"required below -1", model.BatchShiftUpdateItem{ID: 5, Required: ptrInt(-3)}, []string{"shifts[0].required"}},
		{"comment de too long", model.BatchShiftUpdateItem{ID: 5, CommentDE: ptrStr(strings.Repeat("a", MaxCommentLength+1))}, []string{"shifts[0].comment_de"}},
		{"comment en at limit", model.BatchShiftUpdateItem{ID: 5, CommentEN: ptrStr(strings.Repeat("a", MaxCommentLength))}, nil},
		{"several errors", model.BatchShiftUpdateItem{ID: 0, Duration: ptrInt(0), Required: ptrInt(-2)},
			[]string{"shifts[0].id", "shifts[0].duration", "shifts[0].required"}},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			req := &model.BatchShiftUpdateRequest{Shifts: []model.BatchShiftUpdateItem{tt.item}}
			sameFields(t, ValidateBatchShiftUpdateRequest(req), tt.want)
		})
	}

	t.Run("empty array", func(t *testing.T) {
		sameFields(t, ValidateBatchShiftUpdateRequest(&model.BatchShiftUpdateRequest{}), []string{"shifts"})
	})
	t.Run("101 items", func(t *testing.T) {
		items := make([]model.BatchShiftUpdateItem, 101)
		for i := range items {
			items[i] = model.BatchShiftUpdateItem{ID: int64(i + 1)}
		}
		sameFields(t, ValidateBatchShiftUpdateRequest(&model.BatchShiftUpdateRequest{Shifts: items}), []string{"shifts"})
	})
	t.Run("sanitised comment copied back through pointer", func(t *testing.T) {
		req := &model.BatchShiftUpdateRequest{Shifts: []model.BatchShiftUpdateItem{{ID: 5, CommentDE: ptrStr("<i>Neu</i>")}}}
		if r := ValidateBatchShiftUpdateRequest(req); r.HasErrors() {
			t.Fatalf("unexpected errors: %+v", r.Errors)
		}
		if got := *req.Shifts[0].CommentDE; got != "Neu" {
			t.Errorf("CommentDE = %q, want %q", got, "Neu")
		}
	})
	t.Run("nil comment stays nil", func(t *testing.T) {
		req := &model.BatchShiftUpdateRequest{Shifts: []model.BatchShiftUpdateItem{{ID: 5}}}
		ValidateBatchShiftUpdateRequest(req)
		if req.Shifts[0].CommentDE != nil || req.Shifts[0].CommentEN != nil {
			t.Error("nil comment was set")
		}
	})

	t.Run("with plan dates checks only items with start time", func(t *testing.T) {
		outside := mustDT(t, "2026-02-27T10:00")
		inside := mustDT(t, "2026-03-02T10:00")
		req := &model.BatchShiftUpdateRequest{Shifts: []model.BatchShiftUpdateItem{
			{ID: 1},
			{ID: 2, StartTime: &outside},
			{ID: 3, StartTime: &inside},
		}}
		r := ValidateBatchShiftUpdateRequestWithPlanDates(req, mustDate(t, "2026-03-01"), mustDate(t, "2026-03-03"), "00:00")
		sameFields(t, r, []string{"shifts[1].start_time"})
	})
}

func TestBatchShiftDelete(t *testing.T) {
	tests := []struct {
		name string
		ids  []int64
		want []string
	}{
		{"valid", []int64{1, 2}, nil},
		{"empty", nil, []string{"shift_ids"}},
		{"zero and negative ids", []int64{1, 0, 2, -3}, []string{"shift_ids[1]", "shift_ids[3]"}},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			sameFields(t, ValidateBatchShiftDeleteRequest(&model.BatchShiftDeleteRequest{ShiftIDs: tt.ids}), tt.want)
		})
	}

	t.Run("exactly 100 ids", func(t *testing.T) {
		ids := make([]int64, 100)
		for i := range ids {
			ids[i] = int64(i + 1)
		}
		if r := ValidateBatchShiftDeleteRequest(&model.BatchShiftDeleteRequest{ShiftIDs: ids}); r.HasErrors() {
			t.Errorf("unexpected errors: %+v", r.Errors)
		}
	})
	t.Run("101 ids", func(t *testing.T) {
		ids := make([]int64, 101)
		for i := range ids {
			ids[i] = int64(i + 1)
		}
		sameFields(t, ValidateBatchShiftDeleteRequest(&model.BatchShiftDeleteRequest{ShiftIDs: ids}), []string{"shift_ids"})
	})
}

func TestValidateParticipantName(t *testing.T) {
	tests := []struct {
		name      string
		in        string
		want      string
		wantField string
		wantCode  string
	}{
		{"plain", "Anna", "Anna", "", ""},
		{"spaces collapsed and trimmed", "  Anna   Maria  ", "Anna Maria", "", ""},
		{"tabs and line breaks collapsed", "Anna\tMaria\n", "Anna Maria", "", ""},
		{"umlauts kept", "Jörg", "Jörg", "", ""},
		{"empty", "", "", "name", CodeRequired},
		{"only blanks", "   ", "", "name", CodeRequired},
		{"only tags", "<b></b>", "", "name", CodeRequired},
		{"tag leaves blank at edge", "Anna<b> </b>", "Anna", "", ""},
		{"tags removed", "<i>Eva</i>", "Eva", "", ""},
		{"ampersand stored escaped", "A&B", "A&amp;B", "", ""},
		{"20 umlauts are 20 characters", strings.Repeat("ä", 20), strings.Repeat("ä", 20), "", ""},
		{"21 characters too long", strings.Repeat("a", 21), strings.Repeat("a", 21), "name", CodeTooLong},
		{"escaped ampersand counts once", strings.Repeat("a", 19) + "&", strings.Repeat("a", 19) + "&amp;", "", ""},
		{"zero width space rejected", "Anna​Maria", "", "name", CodeInvalidValue},
		{"bidi override rejected", "Anna‮Maria", "", "name", CodeInvalidValue},
		{"control character rejected", "Anna\x00", "", "name", CodeInvalidValue},
		{"only invisible character is not required", "​", "", "name", CodeInvalidValue},
		{"hidden character inside tag rejected before sanitising", "<b>​</b>Anna", "", "name", CodeInvalidValue},
		{"zero width joiner kept", "👨‍👩", "👨‍👩", "", ""},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got, r := ValidateParticipantName(tt.in)
			if got != tt.want {
				t.Errorf("name = %q, want %q", got, tt.want)
			}
			if tt.wantCode == "" {
				if r.HasErrors() {
					t.Errorf("unexpected errors: %+v", r.Errors)
				}
				return
			}
			if len(r.Errors) != 1 || r.Errors[0].Field != tt.wantField || r.Errors[0].Code != tt.wantCode {
				t.Errorf("errors = %+v, want one %q error for %q", r.Errors, tt.wantCode, tt.wantField)
			}
		})
	}
}

func TestShiftLinkValidation(t *testing.T) {
	cases := []struct {
		name        string
		url, de, en string
		want        []string
		wantURL     string
	}{
		{"none", "", "", "", nil, ""},
		{"url only", "https://example.org/a?x=1&y=2", "", "", nil, "https://example.org/a?x=1&y=2"},
		{"trimmed", "  http://example.org  ", "", "", nil, "http://example.org"},
		{"with labels", "https://example.org", "Plan", "Map", nil, "https://example.org"},
		{"ampersand in label stays plain", "https://example.org", "A & B", "C & D", nil, "https://example.org"},
		{"javascript", "javascript:alert(1)", "", "", []string{"link_url"}, "javascript:alert(1)"},
		{"relative", "/foo", "", "", []string{"link_url"}, "/foo"},
		{"no host", "https://", "", "", []string{"link_url"}, "https://"},
		{"space inside", "https://example.org/a b", "", "", []string{"link_url"}, "https://example.org/a b"},
		{"too long", "https://example.org/" + strings.Repeat("a", MaxLinkURLLength), "", "", []string{"link_url"}, ""},
		{"label without url", "", "Plan", "Map", []string{"link_label_de"}, ""},
		{"one label only", "https://example.org", "Plan", "", []string{"link_label_de"}, "https://example.org"},
		{"label too long", "https://example.org", strings.Repeat("a", MaxLinkLabelLength+1), "x", []string{"link_label_de"}, "https://example.org"},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			r := NewResult()
			u, de, en := c.url, c.de, c.en
			validateLink(&u, &de, &en, "", r)
			sameFields(t, r, c.want)
			if c.name == "ampersand in label stays plain" && (de != "A & B" || en != "C & D") {
				t.Errorf("labels = %q %q, want them unescaped", de, en)
			}
			if c.name != "too long" && u != c.wantURL {
				t.Errorf("url = %q, want %q", u, c.wantURL)
			}
		})
	}
}
