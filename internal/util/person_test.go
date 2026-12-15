package util

import "testing"

func TestPersonKeySamePerson(t *testing.T) {
	// Each pair must produce the same key.
	pairs := []struct {
		name string
		a, b string
	}{
		{"case", "Anna", "anna"},
		{"upper case", "Anna", "ANNA"},
		{"surrounding whitespace", "  Anna  ", "Anna"},
		{"inner whitespace runs", "Anna   Müller", "Anna Müller"},
		{"tab and newline as whitespace", "Anna\t\nMüller", "Anna Müller"},
		{"non-breaking space", "Anna Müller", "Anna Müller"},
		{"full-width letters", "ＡＮＮＡ", "anna"},
		{"ligature", "ﬁsh", "fish"},
		{"decomposed umlaut", "Müller", "Müller"},
		{"sharp s folds to ss", "Straße", "STRASSE"},
		{"long s folds to s", "ſ", "s"},
		{"final sigma and sigma", "ΣΑΣ", "σας"},
		{"zero width space removed", "An​na", "anna"},
		{"zero width joiner removed", "An‍na", "anna"},
		{"soft hyphen removed", "An­na", "anna"},
		{"bidi control removed", "‪Anna‬", "anna"},
		{"dotted capital I folds like i plus combining dot", "İ", "i̇"},
	}
	for _, tc := range pairs {
		t.Run(tc.name, func(t *testing.T) {
			if ka, kb := PersonKey(tc.a), PersonKey(tc.b); ka != kb {
				t.Errorf("PersonKey(%q) = %q, PersonKey(%q) = %q; want equal", tc.a, ka, tc.b, kb)
			}
		})
	}
}

func TestPersonKeyDifferentPeople(t *testing.T) {
	pairs := []struct {
		name string
		a, b string
	}{
		{"different names", "Anna", "Anne"},
		{"umlaut is not an ASCII vowel", "Müller", "Muller"},
		{"different word order", "Anna Müller", "Müller Anna"},
		// Documented limitation: look-alike letters from other scripts stay different.
		{"Cyrillic a is not Latin a", "аnna", "anna"},
	}
	for _, tc := range pairs {
		t.Run(tc.name, func(t *testing.T) {
			if ka, kb := PersonKey(tc.a), PersonKey(tc.b); ka == kb {
				t.Errorf("PersonKey(%q) == PersonKey(%q) = %q; want different", tc.a, tc.b, ka)
			}
		})
	}
}

func TestPersonKeyIdempotent(t *testing.T) {
	for _, in := range []string{"Anna", "  Straße  ", "ＡＮＮＡ", "An​na", "İstanbul", ""} {
		once := PersonKey(in)
		if twice := PersonKey(once); twice != once {
			t.Errorf("PersonKey(PersonKey(%q)) = %q, want %q", in, twice, once)
		}
	}
}

func TestPersonKeyEmpty(t *testing.T) {
	for _, in := range []string{"", "   ", "\t\n", "​"} {
		if got := PersonKey(in); got != "" {
			t.Errorf("PersonKey(%q) = %q, want empty", in, got)
		}
	}
}
