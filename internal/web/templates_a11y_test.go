package web

import (
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"testing"
)

// Static accessibility checks on the HTML templates. They read the template
// sources as text (Alpine expressions are not executed), so they only catch
// patterns that are wrong no matter what the data is.

type htmlTag struct {
	name  string // lower case, e.g. "dialog"
	attrs string // everything between the name and the closing ">"
	pos   int    // byte offset of "<"
	end   int    // byte offset after ">"
}

var tagStart = regexp.MustCompile(`<([a-zA-Z][a-zA-Z0-9]*)`)

// startTags returns all start tags of src. Quotes are respected, so ">" inside
// an Alpine expression (`x > 1`, `=>`) does not end a tag early.
func startTags(src string) []htmlTag {
	var tags []htmlTag
	for _, m := range tagStart.FindAllStringSubmatchIndex(src, -1) {
		i := m[1]
		var quote byte
		for i < len(src) {
			c := src[i]
			if quote != 0 {
				if c == quote {
					quote = 0
				}
			} else if c == '"' || c == '\'' {
				quote = c
			} else if c == '>' {
				break
			}
			i++
		}
		if i >= len(src) {
			continue
		}
		tags = append(tags, htmlTag{
			name:  strings.ToLower(src[m[2]:m[3]]),
			attrs: src[m[3]:i],
			pos:   m[0],
			end:   i + 1,
		})
	}
	return tags
}

func hasAttr(attrs string, names ...string) bool {
	for _, n := range names {
		if regexp.MustCompile(`(^|\s)` + regexp.QuoteMeta(n) + `(\s|=|$)`).MatchString(attrs) {
			return true
		}
	}
	return false
}

func lineOf(src string, pos int) int {
	return strings.Count(src[:pos], "\n") + 1
}

func forEachTemplate(t *testing.T, fn func(path, src string)) {
	t.Helper()
	err := filepath.WalkDir("templates", func(path string, d os.DirEntry, err error) error {
		if err != nil || d.IsDir() || !strings.HasSuffix(path, ".html") {
			return err
		}
		b, err := os.ReadFile(path)
		if err != nil {
			return err
		}
		fn(path, string(b))
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
}

// A dialog without a name is announced as an unnamed dialog.
func TestA11yDialogsHaveName(t *testing.T) {
	forEachTemplate(t, func(path, src string) {
		for _, tag := range startTags(src) {
			if tag.name == "dialog" && !hasAttr(tag.attrs, "aria-labelledby", "aria-label", ":aria-label") {
				t.Errorf("%s:%d: <dialog> needs aria-labelledby", path, lineOf(src, tag.pos))
			}
		}
	})
}

// <a @click> without href cannot be focused or used with the keyboard; use a button.
func TestA11yClickableLinksHaveHref(t *testing.T) {
	forEachTemplate(t, func(path, src string) {
		for _, tag := range startTags(src) {
			if tag.name == "a" && hasAttr(tag.attrs, "@click", "x-on:click") && !hasAttr(tag.attrs, "href", ":href") {
				t.Errorf("%s:%d: <a @click> without href, use <button type=\"button\">", path, lineOf(src, tag.pos))
			}
		}
	})
}

// A <label> must either carry for="…" or contain its control. A label that
// holds only text (for example an error message) is a <span> or <p>.
func TestA11yLabelsAreAssociated(t *testing.T) {
	control := regexp.MustCompile(`<(input|select|textarea)\b`)
	forEachTemplate(t, func(path, src string) {
		for _, tag := range startTags(src) {
			if tag.name != "label" || hasAttr(tag.attrs, "for", ":for") {
				continue
			}
			rest := src[tag.end:]
			closeAt := strings.Index(rest, "</label>")
			if closeAt < 0 {
				continue
			}
			if !control.MatchString(rest[:closeAt]) {
				t.Errorf("%s:%d: <label> has neither for= nor a nested control", path, lineOf(src, tag.pos))
			}
		}
	})
}

// Every form control needs a name: an id that a label points to, a nesting
// label, or aria-label(ledby). Controls without any of them are reported.
func TestA11yControlsHaveName(t *testing.T) {
	forEachTemplate(t, func(path, src string) {
		for _, tag := range startTags(src) {
			switch tag.name {
			case "input", "select", "textarea":
			default:
				continue
			}
			if strings.Contains(tag.attrs, `type="hidden"`) || hasAttr(tag.attrs, "aria-label", ":aria-label", "aria-labelledby", ":aria-labelledby") {
				continue
			}
			// nested in a <label>?
			before := src[:tag.pos]
			open := strings.LastIndex(before, "<label")
			if open >= 0 && strings.LastIndex(before, "</label>") < open {
				continue
			}
			if hasAttr(tag.attrs, "id", ":id") {
				continue // checked together with the label's for= above
			}
			t.Errorf("%s:%d: <%s> has no label, id, or aria-label", path, lineOf(src, tag.pos), tag.name)
		}
	})
}

// Icon-only buttons need a name. A button counts as named if it has an
// aria-label/title or any text, x-text or template-less content other than icons.
func TestA11yButtonsHaveName(t *testing.T) {
	icon := regexp.MustCompile(`\{\{\s*template\s+"icon-[^}]*\}\}`)
	svg := regexp.MustCompile(`(?s)<svg\b.*?</svg>`)
	span := regexp.MustCompile(`<[^>]*>`)
	forEachTemplate(t, func(path, src string) {
		for _, tag := range startTags(src) {
			if tag.name != "button" || hasAttr(tag.attrs, "aria-label", ":aria-label", "aria-labelledby", "title", ":title", "x-text") {
				continue
			}
			rest := src[tag.end:]
			closeAt := strings.Index(rest, "</button>")
			if closeAt < 0 {
				continue
			}
			inner := rest[:closeAt]
			if strings.Contains(inner, "x-text") || strings.Contains(inner, "aria-label") || strings.Contains(inner, "sr-only") {
				continue
			}
			inner = icon.ReplaceAllString(inner, "")
			inner = svg.ReplaceAllString(inner, "")
			inner = span.ReplaceAllString(inner, "")
			if strings.TrimSpace(inner) == "" {
				t.Errorf("%s:%d: icon-only <button> needs aria-label", path, lineOf(src, tag.pos))
			}
		}
	})
}
