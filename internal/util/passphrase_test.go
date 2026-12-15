package util

import (
	"regexp"
	"testing"
)

// passphraseFormat matches four title-cased words followed by two digits. Words may contain
// hyphens ("Clear-Cut"), so the rest of a word is any mix of letters and hyphens.
var passphraseFormat = regexp.MustCompile(`^(?:[A-Z][A-Za-z-]*){4}\d{2}$`)

func TestGenerateFormatAndUniqueness(t *testing.T) {
	gens := map[string]*Generator{
		"Passphrase":   &Passphrase,
		"PwdGenerator": &PwdGenerator,
	}
	for name, g := range gens {
		t.Run(name, func(t *testing.T) {
			seen := map[string]bool{}
			for i := 0; i < 20; i++ {
				got, err := g.Generate()
				if err != nil {
					t.Fatalf("Generate() error: %v", err)
				}
				if got == "" {
					t.Fatal("Generate() returned an empty string")
				}
				if !passphraseFormat.MatchString(got) {
					t.Errorf("Generate() = %q, does not match %s", got, passphraseFormat)
				}
				seen[got] = true
			}
			// 48 bits of entropy: 20 identical results would mean a broken RNG.
			if len(seen) < 2 {
				t.Errorf("Generate() returned the same value every time: %v", seen)
			}
		})
	}
}

func TestGenerateLazyLoadsWordlists(t *testing.T) {
	var g Generator // zero value, no wordlists set
	if _, err := g.Generate(); err != nil {
		t.Fatalf("Generate() on zero Generator: %v", err)
	}
	if len(g.Adjectives) == 0 || len(g.Nouns) == 0 {
		t.Errorf("wordlists not loaded: %d adjectives, %d nouns", len(g.Adjectives), len(g.Nouns))
	}
}

func TestGenerateUsesGivenWordlists(t *testing.T) {
	// With one word per list the result is fully determined except for the digits.
	g := Generator{Adjectives: []string{"quick"}, Nouns: []string{"fox"}}
	got, err := g.Generate()
	if err != nil {
		t.Fatalf("Generate() error: %v", err)
	}
	if !regexp.MustCompile(`^QuickQuickFoxFox\d{2}$`).MatchString(got) {
		t.Errorf("Generate() = %q, want QuickQuickFoxFox plus two digits", got)
	}
}

func TestRandInt(t *testing.T) {
	t.Run("results lie in [0, n)", func(t *testing.T) {
		for _, n := range []int{1, 2, 10, 100} {
			for i := 0; i < 200; i++ {
				v, err := RandInt(n)
				if err != nil {
					t.Fatalf("RandInt(%d) error: %v", n, err)
				}
				if v < 0 || v >= n {
					t.Fatalf("RandInt(%d) = %d, out of range", n, v)
				}
			}
		}
	})

	t.Run("n=1 always yields 0", func(t *testing.T) {
		for i := 0; i < 20; i++ {
			if v, _ := RandInt(1); v != 0 {
				t.Fatalf("RandInt(1) = %d, want 0", v)
			}
		}
	})

	t.Run("covers all values for small n", func(t *testing.T) {
		seen := map[int]bool{}
		for i := 0; i < 500; i++ {
			v, _ := RandInt(5)
			seen[v] = true
		}
		if len(seen) != 5 {
			t.Errorf("RandInt(5) produced %d distinct values in 500 draws, want 5", len(seen))
		}
	})
}
