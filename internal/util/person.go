package util

import (
	"strings"
	"unicode"

	"golang.org/x/text/cases"
	"golang.org/x/text/unicode/norm"
)

// PersonKey groups participations by person. Two names with the same key are the same person.
//
// The key is built in this order: Unicode compatibility normalisation (NFKC: full-width letters, ligatures
// and similar forms become the plain ones), removal of invisible format characters (zero width space,
// joiner and non-joiner, bidi controls, soft hyphen), trimming and collapsing runs of whitespace, full
// Unicode case folding (also ß, long s, final sigma and the dotted capital İ), and NFKC once more.
//
// Not covered: look-alike letters from other scripts (Cyrillic "а" for Latin "a"). They need a confusables
// table; nicknames with such letters stay different people.
//
// The JavaScript counterpart is personKey in static/js/stats/compute.js. It only groups statistics in the
// browser and approximates the folding with toLowerCase, so it can differ for rare letters. The server
// key is the authority for identity.
func PersonKey(name string) string {
	s := norm.NFKC.String(name)
	s = strings.Map(func(r rune) rune {
		if unicode.Is(unicode.Cf, r) {
			return -1
		}
		return r
	}, s)
	s = strings.Join(strings.Fields(s), " ")
	s = cases.Fold().String(s)
	return norm.NFKC.String(s)
}
