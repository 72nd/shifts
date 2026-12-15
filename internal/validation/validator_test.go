package validation

import (
	"strings"
	"testing"
)

// hasCode reports whether r contains an error for field with the given code.
func hasCode(r *Result, field, code string) bool {
	for _, e := range r.Errors {
		if e.Field == field && e.Code == code {
			return true
		}
	}
	return false
}

func TestSanitizeText(t *testing.T) {
	tests := []struct {
		name string
		in   string
		want string
	}{
		{"empty", "", ""},
		{"only spaces", "   ", ""},
		{"trims edges", "  Hallo  ", "Hallo"},
		{"strips tags keeps text", "<b>fett</b>", "fett"},
		{"strips link keeps text", "<a href=\"x\">link</a>", "link"},
		{"script content removed", "<script>alert(1)</script>Hi", "Hi"},
		{"unclosed tag removed", "a<b", "a"},
		{"plain unicode unchanged", "Zoë", "Zoë"},
		// Trimming happens after sanitising, so a blank left by a tag is removed as well.
		{"tag at edge leaves no blank", "Anna<b> </b>", "Anna"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := SanitizeText(tt.in); got != tt.want {
				t.Errorf("SanitizeText(%q) = %q, want %q", tt.in, got, tt.want)
			}
		})
	}
}

func TestValidateRequired(t *testing.T) {
	tests := []struct {
		name    string
		in      string
		want    string
		wantErr bool
	}{
		{"valid", "Plan", "Plan", false},
		{"empty", "", "", true},
		{"only spaces", " \t ", "", true},
		{"only tags", "<b></b>", "", true},
		{"sanitised and kept", "<i>Kasse</i>", "Kasse", false},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			r := NewResult()
			got := ValidateRequired(tt.in, "title", "Title", r)
			if got != tt.want {
				t.Errorf("value = %q, want %q", got, tt.want)
			}
			if r.HasErrors() != tt.wantErr {
				t.Errorf("HasErrors() = %v, want %v", r.HasErrors(), tt.wantErr)
			}
			if tt.wantErr && !hasCode(r, "title", CodeRequired) {
				t.Errorf("missing %q error for field title: %+v", CodeRequired, r.Errors)
			}
		})
	}
}

func TestValidateOptional(t *testing.T) {
	tests := []struct {
		name string
		in   string
		want string
	}{
		{"empty stays empty", "", ""},
		{"blank becomes empty", "  ", ""},
		{"tags removed", "<script>x</script>Text", "Text"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := ValidateOptional(tt.in); got != tt.want {
				t.Errorf("ValidateOptional(%q) = %q, want %q", tt.in, got, tt.want)
			}
		})
	}
}

// ASCII only: the length checks count bytes of the escaped text (see the report).
func TestValidateMaxLength(t *testing.T) {
	tests := []struct {
		name    string
		in      string
		maxLen  int
		want    string
		wantErr bool
	}{
		{"empty is allowed", "", 5, "", false},
		{"exactly max", "abcde", 5, "abcde", false},
		{"one over max", "abcdef", 5, "abcdef", true},
		{"tags do not count", "<b>abc</b>", 3, "abc", false},
		{"blank does not count", "   ab   ", 2, "ab", false},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			r := NewResult()
			got := ValidateMaxLength(tt.in, "f", "Field", tt.maxLen, r)
			if got != tt.want {
				t.Errorf("value = %q, want %q", got, tt.want)
			}
			if r.HasErrors() != tt.wantErr {
				t.Errorf("HasErrors() = %v, want %v (errors %+v)", r.HasErrors(), tt.wantErr, r.Errors)
			}
			if tt.wantErr && !hasCode(r, "f", CodeTooLong) {
				t.Errorf("missing %q error: %+v", CodeTooLong, r.Errors)
			}
		})
	}
}

// ASCII only: the length checks count bytes of the escaped text (see the report).
func TestValidateRequiredMaxLength(t *testing.T) {
	tests := []struct {
		name     string
		in       string
		maxLen   int
		want     string
		wantCode string
	}{
		{"valid", "Plan", 10, "Plan", ""},
		{"empty", "", 10, "", CodeRequired},
		{"only blanks", "   ", 10, "", CodeRequired},
		{"only tags", "<b></b>", 10, "", CodeRequired},
		{"exactly max", "abcde", 5, "abcde", ""},
		{"one over max", "abcdef", 5, "abcdef", CodeTooLong},
		{"required wins over length", "", 0, "", CodeRequired},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			r := NewResult()
			got := ValidateRequiredMaxLength(tt.in, "f", "Field", tt.maxLen, r)
			if got != tt.want {
				t.Errorf("value = %q, want %q", got, tt.want)
			}
			if tt.wantCode == "" {
				if r.HasErrors() {
					t.Errorf("unexpected errors: %+v", r.Errors)
				}
				return
			}
			if len(r.Errors) != 1 || r.Errors[0].Code != tt.wantCode {
				t.Errorf("errors = %+v, want exactly one with code %q", r.Errors, tt.wantCode)
			}
		})
	}
}

func TestCanonicalName(t *testing.T) {
	tests := []struct {
		name string
		in   string
		want string
	}{
		{"empty", "", ""},
		{"trims and collapses spaces", "  Anna   Maria  ", "Anna Maria"},
		{"tabs and line breaks collapse", "Anna\t\nMaria", "Anna Maria"},
		{"non-breaking space collapses", "Anna Maria", "Anna Maria"},
		{"decomposed umlaut to NFC", "Jörg", "Jörg"},
		{"already canonical unchanged", "Zoë", "Zoë"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := canonicalName(tt.in); got != tt.want {
				t.Errorf("canonicalName(%q) = %q, want %q", tt.in, got, tt.want)
			}
		})
	}
}

func TestHasHiddenRune(t *testing.T) {
	tests := []struct {
		name string
		in   string
		want bool
	}{
		{"plain text", "Anna", false},
		{"umlauts", "Jörg Müller", false},
		{"ordinary space", "Anna Maria", false},
		{"non-breaking space is visible", "a b", false},
		{"zero width space", "a​b", true},
		{"zero width no-break space (BOM)", "a\ufeffb", true},
		{"soft hyphen", "a­b", true},
		{"bidi override", "a‮b", true},
		{"left-to-right mark", "a‎b", true},
		{"control character", "a\x07b", true},
		{"nul byte", "a\x00b", true},
		{"line separator", "a b", true},
		{"paragraph separator", "a b", true},
		{"hangul filler", "aㅤb", true},
		{"braille blank", "a⠀b", true},
		{"combining grapheme joiner", "a͏b", true},
		{"zero width joiner allowed", "👨‍👩", false},
		{"zero width non-joiner allowed", "ۀ‌ی", false},
		{"emoji with skin tone", "👍🏽", false},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := hasHiddenRune(tt.in); got != tt.want {
				t.Errorf("hasHiddenRune(%q) = %v, want %v", tt.in, got, tt.want)
			}
		})
	}
}

func TestLengthOfText(t *testing.T) {
	tests := []struct {
		name string
		in   string
		want int
	}{
		{"empty", "", 0},
		{"ascii", "Anna", 4},
		{"umlauts count as one character", "Jörg", 4},
		{"escaped ampersand counts as one", "A&amp;B", 3},
		{"escaped less-than counts as one", "&lt;", 1},
		{"emoji counts as one character", "👍", 1},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := lengthOfText(tt.in); got != tt.want {
				t.Errorf("lengthOfText(%q) = %d, want %d", tt.in, got, tt.want)
			}
		})
	}
}

func TestItoa(t *testing.T) {
	tests := map[int]string{0: "0", 5: "5", -7: "-7", 1234: "1234", 10000: "10000"}
	for n, want := range tests {
		t.Run(want, func(t *testing.T) {
			if got := itoa(n); got != want {
				t.Errorf("itoa(%d) = %q, want %q", n, got, want)
			}
		})
	}
}

func TestResult(t *testing.T) {
	t.Run("new result is empty and not nil", func(t *testing.T) {
		r := NewResult()
		if r.Errors == nil {
			t.Error("Errors is nil, want empty slice")
		}
		if r.HasErrors() {
			t.Error("HasErrors() = true on new result")
		}
		if r.FirstError() != "" {
			t.Errorf("FirstError() = %q, want empty", r.FirstError())
		}
	})

	t.Run("add helpers set code and message", func(t *testing.T) {
		r := NewResult()
		r.AddRequired("a", "Name")
		r.AddTooLong("b", "Name", 20)
		r.AddInvalid("c", "custom message")
		want := []ValidationError{
			{Field: "a", Code: CodeRequired, Message: "Name is required"},
			{Field: "b", Code: CodeTooLong, Message: "Name cannot exceed 20 characters"},
			{Field: "c", Code: CodeInvalidValue, Message: "custom message"},
		}
		if len(r.Errors) != len(want) {
			t.Fatalf("got %d errors, want %d", len(r.Errors), len(want))
		}
		for i := range want {
			if r.Errors[i] != want[i] {
				t.Errorf("error %d = %+v, want %+v", i, r.Errors[i], want[i])
			}
		}
		if !r.HasErrors() {
			t.Error("HasErrors() = false after Add")
		}
		if r.FirstError() != "Name is required" {
			t.Errorf("FirstError() = %q", r.FirstError())
		}
	})

	t.Run("add tooLong zero max", func(t *testing.T) {
		r := NewResult()
		r.AddTooLong("f", "F", 0)
		if !strings.Contains(r.FirstError(), "cannot exceed 0 characters") {
			t.Errorf("FirstError() = %q", r.FirstError())
		}
	})

	t.Run("merge appends and ignores nil", func(t *testing.T) {
		a := NewResult()
		a.AddRequired("x", "X")
		b := NewResult()
		b.AddInvalid("y", "bad")
		a.Merge(b)
		a.Merge(nil)
		if len(a.Errors) != 2 || a.Errors[1].Field != "y" {
			t.Errorf("Merge result = %+v", a.Errors)
		}
	})

	t.Run("merge with prefix prefixes every field", func(t *testing.T) {
		item := NewResult()
		item.AddRequired("title", "Title")
		item.AddInvalid("duration", "bad")
		r := NewResult()
		r.MergeWithPrefix(item, "shifts[3].")
		r.MergeWithPrefix(nil, "shifts[4].")
		if len(r.Errors) != 2 {
			t.Fatalf("got %d errors, want 2", len(r.Errors))
		}
		if r.Errors[0].Field != "shifts[3].title" || r.Errors[0].Code != CodeRequired {
			t.Errorf("error 0 = %+v", r.Errors[0])
		}
		if r.Errors[1].Field != "shifts[3].duration" || r.Errors[1].Message != "bad" {
			t.Errorf("error 1 = %+v", r.Errors[1])
		}
	})

	t.Run("merge keeps errors of the receiver first", func(t *testing.T) {
		r := NewResult()
		r.AddRequired("first", "First")
		other := NewResult()
		other.AddRequired("second", "Second")
		r.Merge(other)
		if r.FirstError() != "First is required" {
			t.Errorf("FirstError() = %q", r.FirstError())
		}
	})
}
