package validation

import (
	"html"
	"slices"
	"strings"
	"unicode"
	"unicode/utf8"

	"github.com/72nd/shifts/internal/model"
)

const (
	// MaxProgramBatch is the highest number of program items in one batch request.
	MaxProgramBatch = 500
	// maxProgramDuration is 31 days, like a shift.
	maxProgramDuration = 44640
	// MaxExternalIDLength fits UUIDs, URLs of an item and composed keys.
	MaxExternalIDLength = 200
)

// ProgramRules are the settings of a plan that program items are checked against.
type ProgramRules struct {
	Start, End   model.Date
	Boundary     string
	Multilingual bool
}

// ValidateProgramItem checks and sanitises one program item in place.
func ValidateProgramItem(item *model.ProgramItemRequest, rules ProgramRules) *Result {
	r := NewResult()
	validateProgramStart(item.StartTime, rules, r)
	validateProgramDuration(item.Duration, r)
	item.TitleEN = programTitle(item.TitleEN, "title_en", "English title", true, r)
	if rules.Multilingual {
		item.TitleDE = programTitle(item.TitleDE, "title_de", "German title", true, r)
	} else {
		item.TitleDE = ""
	}
	item.DescriptionDE = ValidateMaxLength(item.DescriptionDE, "description_de", "German description", MaxDescriptionLength, r)
	item.DescriptionEN = ValidateMaxLength(item.DescriptionEN, "description_en", "English description", MaxDescriptionLength, r)
	item.LinkURL = validateLinkURL(item.LinkURL, "link_url", r)
	if item.ExternalID != nil {
		v := validateExternalID(*item.ExternalID, r)
		item.ExternalID = &v
	}
	item.TypeIDs = uniqueIDs(item.TypeIDs)
	return r
}

// ValidateProgramBatch checks a batch create request. Messages name the item by its position.
func ValidateProgramBatch(req *model.BatchProgramCreateRequest, rules ProgramRules) *Result {
	r := NewResult()
	if !checkProgramBatchSize(len(req.Items), "items", r) {
		return r
	}
	for i := range req.Items {
		mergeItem(r, ValidateProgramItem(&req.Items[i], rules), i)
	}
	return r
}

// ValidateProgramPatches checks the fields that are set in a batch update.
func ValidateProgramPatches(req *model.BatchProgramUpdateRequest, rules ProgramRules) *Result {
	r := NewResult()
	if !checkProgramBatchSize(len(req.Items), "items", r) {
		return r
	}
	seen := map[int64]bool{}
	for i := range req.Items {
		p := &req.Items[i]
		ir := NewResult()
		switch {
		case p.ID < 1:
			ir.AddRequired("id", "ID")
		case seen[p.ID]:
			ir.AddInvalid("id", "The same ID appears twice")
		}
		seen[p.ID] = true
		if p.StartTime != nil {
			validateProgramStart(*p.StartTime, rules, ir)
		}
		if p.Duration != nil {
			validateProgramDuration(*p.Duration, ir)
		}
		if p.TitleEN != nil {
			v := programTitle(*p.TitleEN, "title_en", "English title", true, ir)
			p.TitleEN = &v
		}
		if p.TitleDE != nil {
			v := ""
			if rules.Multilingual {
				v = programTitle(*p.TitleDE, "title_de", "German title", true, ir)
			}
			p.TitleDE = &v
		}
		if p.DescriptionDE != nil {
			v := ValidateMaxLength(*p.DescriptionDE, "description_de", "German description", MaxDescriptionLength, ir)
			p.DescriptionDE = &v
		}
		if p.DescriptionEN != nil {
			v := ValidateMaxLength(*p.DescriptionEN, "description_en", "English description", MaxDescriptionLength, ir)
			p.DescriptionEN = &v
		}
		if p.LinkURL != nil {
			v := validateLinkURL(*p.LinkURL, "link_url", ir)
			p.LinkURL = &v
		}
		if p.ExternalID != nil {
			v := validateExternalID(*p.ExternalID, ir)
			p.ExternalID = &v
		}
		if p.TypeIDs != nil {
			p.TypeIDs = uniqueIDs(p.TypeIDs)
		}
		mergeItem(r, ir, i)
	}
	return r
}

// ValidateProgramDelete checks a batch delete request.
func ValidateProgramDelete(req *model.BatchProgramDeleteRequest) *Result {
	r := NewResult()
	if checkProgramBatchSize(len(req.IDs), "ids", r) {
		req.IDs = uniqueIDs(req.IDs)
	}
	return r
}

func checkProgramBatchSize(n int, field string, r *Result) bool {
	switch {
	case n == 0:
		r.AddRequired(field, field)
	case n > MaxProgramBatch:
		r.AddInvalid(field, "Batch operations are limited to "+itoa(MaxProgramBatch)+" items")
	default:
		return true
	}
	return false
}

// mergeItem adds the errors of item i with its index in field and message.
func mergeItem(r, item *Result, i int) {
	prefix := "items[" + itoa(i) + "]"
	for _, e := range item.Errors {
		r.Add(prefix+"."+e.Field, e.Code, prefix+": "+e.Message)
	}
}

func validateProgramStart(start model.DateTime, rules ProgramRules, r *Result) {
	if start.IsZero() {
		r.AddRequired("start_time", "Start time")
		return
	}
	if rules.Start.IsZero() || rules.End.IsZero() {
		return
	}
	boundary, _ := model.ParseBoundary(rules.Boundary)
	day := start.LogicalDay(boundary)
	if day.Before(rules.Start.Time) || day.After(rules.End.Time) {
		r.Add("start_time", CodeInvalidValue, "Start time is outside the plan period")
	}
}

func validateProgramDuration(minutes int, r *Result) {
	if minutes < 1 || minutes > maxProgramDuration {
		r.AddInvalid("duration", "Duration must be between 1 and "+itoa(maxProgramDuration)+" minutes")
	}
}

// validateExternalID trims a foreign ID. It is opaque: not sanitised as text, only control characters
// are rejected.
func validateExternalID(value string, r *Result) string {
	value = strings.TrimSpace(value)
	switch {
	case utf8.RuneCountInString(value) > MaxExternalIDLength:
		r.AddTooLong("external_id", "External ID", MaxExternalIDLength)
	case strings.ContainsFunc(value, unicode.IsControl):
		r.AddInvalid("external_id", "External ID must not contain control characters")
	}
	return value
}

// programTitle returns the title as plain text: it is only shown as text, so "&" must stay "&".
func programTitle(value, field, name string, required bool, r *Result) string {
	if required && strings.TrimSpace(SanitizeText(value)) == "" {
		r.AddRequired(field, name)
		return ""
	}
	return html.UnescapeString(ValidateMaxLength(value, field, name, MaxTitleLength, r))
}

// uniqueIDs sorts the IDs and drops duplicates; the result is never nil.
func uniqueIDs(ids []int64) []int64 {
	out := append([]int64{}, ids...)
	slices.Sort(out)
	return slices.Compact(out)
}
