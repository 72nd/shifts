package validation

import (
	"fmt"
	"net/url"
	"strings"
	"unicode"
	"unicode/utf8"

	"github.com/72nd/shifts/internal/model"
)

// MaxPlanLinks is the highest number of event links per plan.
const MaxPlanLinks = 8

// validatePlanLinks checks and sanitises the event links of a plan in place. Labels are plain text (see
// validateLinkLabel); the German label is only kept in multilingual plans.
func validatePlanLinks(links []model.PlanLink, multilingual bool, r *Result) {
	if len(links) > MaxPlanLinks {
		r.AddInvalid("links", fmt.Sprintf("At most %d links per plan", MaxPlanLinks))
		return
	}
	for i := range links {
		prefix := fmt.Sprintf("links[%d].", i)
		l := &links[i]
		l.URL = validatePlanLinkURL(l.URL, prefix+"url", r)
		if strings.TrimSpace(l.LabelEN) == "" {
			r.AddRequired(prefix+"label_en", "English link label")
		} else {
			l.LabelEN = validateLinkLabel(l.LabelEN, prefix+"label_en", "English link label", r)
		}
		if !multilingual {
			l.LabelDE = ""
		} else if strings.TrimSpace(l.LabelDE) == "" {
			r.AddRequired(prefix+"label_de", "German link label")
		} else {
			l.LabelDE = validateLinkLabel(l.LabelDE, prefix+"label_de", "German link label", r)
		}
	}
}

// validatePlanLinkURL trims the URL and checks that it is an absolute http or https URL, a mailto address
// or a tel number. It is not sanitised as text (that would turn "&" into "&amp;"); output is escaped on render.
func validatePlanLinkURL(raw, field string, r *Result) string {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		r.AddRequired(field, "Link")
		return ""
	}
	if utf8.RuneCountInString(raw) > MaxLinkURLLength {
		r.AddTooLong(field, "Link", MaxLinkURLLength)
		return raw
	}
	for _, c := range raw {
		if unicode.IsSpace(c) || unicode.IsControl(c) {
			r.AddInvalid(field, "Link must not contain spaces or control characters")
			return raw
		}
	}
	const msg = "Link must be an absolute http or https URL, a mailto: address or a tel: number"
	u, err := url.Parse(raw)
	if err != nil {
		r.AddInvalid(field, msg)
		return raw
	}
	ok := false
	switch strings.ToLower(u.Scheme) {
	case "http", "https":
		ok = u.Host != ""
	case "mailto":
		// exactly one @ in the address part, no "//" authority
		rest := raw[len("mailto:"):]
		addr, _, _ := strings.Cut(rest, "?")
		ok = !strings.HasPrefix(rest, "//") && strings.Count(addr, "@") == 1 && addr != "@"
	case "tel":
		ok = validTel(raw[len("tel:"):])
	}
	if !ok {
		r.AddInvalid(field, msg)
	}
	return raw
}

// validTel accepts 3 to 32 characters from 0-9 + - . ( ), with "+" only at the start.
func validTel(num string) bool {
	if n := utf8.RuneCountInString(num); n < 3 || n > 32 {
		return false
	}
	for i, c := range num {
		switch {
		case c >= '0' && c <= '9', c == '-', c == '.', c == '(', c == ')':
		case c == '+' && i == 0:
		default:
			return false
		}
	}
	return true
}
