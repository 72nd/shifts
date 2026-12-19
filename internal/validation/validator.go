// Package validation provides centralized input validation for the shifts application.
// It supports collecting multiple validation errors for batch operations.
package validation

import (
	"html"
	"strings"
	"unicode"
	"unicode/utf8"

	"github.com/microcosm-cc/bluemonday"
	"golang.org/x/text/unicode/norm"
)

// Common validation limits
const (
	MaxTitleLength       = 150
	MaxNameLength        = 20
	MaxDescriptionLength = 5000
	MaxLocationLength    = 200
	MaxCommentLength     = 2000
	MaxLinkURLLength     = 2048
	MaxLinkLabelLength   = 60

	// MaxShiftDuration is the longest shift in minutes (31 days); MaxRequired the highest number of people per shift.
	MaxShiftDuration = 31 * 24 * 60
	MaxRequired      = 10000
)

// Common validation error codes
const (
	CodeRequired     = "required"
	CodeTooLong      = "too_long"
	CodeInvalidValue = "invalid_value"
)

// ValidationError represents a single validation error for a specific field.
type ValidationError struct {
	Field   string `json:"field"`
	Code    string `json:"code"`
	Message string `json:"message"`
}

// Result collects validation errors and provides utility methods.
type Result struct {
	Errors []ValidationError `json:"errors,omitempty"`
}

// NewResult creates a new empty validation result.
func NewResult() *Result {
	return &Result{
		Errors: []ValidationError{},
	}
}

// HasErrors returns true if there are any validation errors.
func (r *Result) HasErrors() bool {
	return len(r.Errors) > 0
}

// Add appends a new validation error to the result.
func (r *Result) Add(field, code, message string) {
	r.Errors = append(r.Errors, ValidationError{
		Field:   field,
		Code:    code,
		Message: message,
	})
}

// AddRequired adds a "field is required" error.
func (r *Result) AddRequired(field, displayName string) {
	r.Add(field, CodeRequired, displayName+" is required")
}

// AddTooLong adds a "field exceeds max length" error.
func (r *Result) AddTooLong(field, displayName string, maxLen int) {
	r.Add(field, CodeTooLong, displayName+" cannot exceed "+itoa(maxLen)+" characters")
}

// AddInvalid adds an "invalid value" error with a custom message.
func (r *Result) AddInvalid(field, message string) {
	r.Add(field, CodeInvalidValue, message)
}

// Merge combines another validation result into this one.
// Useful for combining results from nested validations.
func (r *Result) Merge(other *Result) {
	if other == nil {
		return
	}
	r.Errors = append(r.Errors, other.Errors...)
}

// MergeWithPrefix combines another validation result, prefixing all field names.
// Useful for batch operations: MergeWithPrefix(itemResult, "items[0].")
func (r *Result) MergeWithPrefix(other *Result, prefix string) {
	if other == nil {
		return
	}
	for _, err := range other.Errors {
		r.Errors = append(r.Errors, ValidationError{
			Field:   prefix + err.Field,
			Code:    err.Code,
			Message: err.Message,
		})
	}
}

// FirstError returns the first error message, or empty string if no errors.
func (r *Result) FirstError() string {
	if len(r.Errors) == 0 {
		return ""
	}
	return r.Errors[0].Message
}

// sanitizer is the shared bluemonday policy for text sanitization.
var sanitizer *bluemonday.Policy

func init() {
	sanitizer = bluemonday.StrictPolicy()
}

// SanitizeText removes potentially dangerous HTML tags and trims whitespace.
func SanitizeText(text string) string {
	if text == "" {
		return ""
	}
	// Trim after sanitizing: removing tags can leave whitespace at the ends ("<b> </b>x").
	return strings.TrimSpace(sanitizer.Sanitize(text))
}

// ValidateRequired checks if a string is non-empty after trimming.
func ValidateRequired(value, field, displayName string, r *Result) string {
	value = SanitizeText(value)
	if value == "" {
		r.AddRequired(field, displayName)
	}
	return value
}

// ValidateOptional sanitizes an optional string field.
func ValidateOptional(value string) string {
	return SanitizeText(value)
}

// ValidateMaxLength checks if a string exceeds the maximum length.
// Returns the sanitized value.
func ValidateMaxLength(value, field, displayName string, maxLen int, r *Result) string {
	value = SanitizeText(value)
	if lengthOfText(value) > maxLen {
		r.AddTooLong(field, displayName, maxLen)
	}
	return value
}

// ValidateRequiredMaxLength combines required and max length validation.
// Returns the sanitized value.
func ValidateRequiredMaxLength(value, field, displayName string, maxLen int, r *Result) string {
	value = SanitizeText(value)
	if value == "" {
		r.AddRequired(field, displayName)
		return value
	}
	if lengthOfText(value) > maxLen {
		r.AddTooLong(field, displayName, maxLen)
	}
	return value
}

// itoa is a simple int to string converter to avoid importing strconv.
func itoa(n int) string {
	if n == 0 {
		return "0"
	}
	if n < 0 {
		return "-" + itoa(-n)
	}
	var digits []byte
	for n > 0 {
		digits = append([]byte{byte('0' + n%10)}, digits...)
		n /= 10
	}
	return string(digits)
}

// canonicalName brings a nickname into one form: Unicode NFC, trimmed, runs of whitespace
// (including tabs and line breaks) collapsed to one space.
func canonicalName(s string) string {
	return strings.Join(strings.Fields(norm.NFC.String(s)), " ")
}

// hasHiddenRune reports whether s contains a character that is invisible or changes the
// text direction: control characters, line and paragraph separators, format characters
// (zero width space, bidi overrides, soft hyphen, ...) and a few blank-looking letters.
// The zero width joiner and non-joiner stay allowed: emoji sequences and several scripts
// (for example Persian) need them.
func hasHiddenRune(s string) bool {
	for _, c := range s {
		if c == '\u200c' || c == '\u200d' {
			continue
		}
		if unicode.In(c, unicode.Cc, unicode.Cf, unicode.Zl, unicode.Zp) {
			return true
		}
		switch c {
		case '\u034f', '\u115f', '\u1160', '\u2800', '\u3164', '\uffa0':
			return true
		}
	}
	return false
}

// lengthOfText counts the characters of a sanitised text as the user typed them: SanitizeText stores
// HTML-escaped text ("&amp;"), which must not count as five characters.
func lengthOfText(s string) int {
	return utf8.RuneCountInString(html.UnescapeString(s))
}
