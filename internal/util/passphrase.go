package util

import (
	"bufio"
	"crypto/rand"
	"embed"
	"fmt"
	"math/big"

	"golang.org/x/text/cases"
	"golang.org/x/text/language"
)

//go:embed static/adjectives.txt static/nouns.txt
var wordlists embed.FS

var Passphrase = Generator{
	Adjectives: []string{},
	Nouns:      []string{},
}

type Generator struct {
	Adjectives []string
	Nouns      []string
}

var PwdGenerator = Generator{}

func (g *Generator) Generate() (string, error) {
	if err := g.ensureLoaded(); err != nil {
		return "", err
	}
	// Two adjectives, two nouns and two digits: about 48 bits of entropy.
	var words [4]string
	for i := range words {
		list := g.Adjectives
		if i >= 2 {
			list = g.Nouns
		}
		n, err := RandInt(len(list))
		if err != nil {
			return "", err
		}
		words[i] = cases.Title(language.English, cases.NoLower).String(list[n])
	}
	digits, err := RandInt(100)
	if err != nil {
		return "", err
	}
	return fmt.Sprintf("%s%s%s%s%02d", words[0], words[1], words[2], words[3], digits), nil
}

// RandInt returns a cryptographically secure random number in [0, n).
func RandInt(n int) (int, error) {
	v, err := rand.Int(rand.Reader, big.NewInt(int64(n)))
	if err != nil {
		return 0, err
	}
	return int(v.Int64()), nil
}

func (g *Generator) ensureLoaded() error {
	if len(g.Adjectives) == 0 {
		adjectives, err := loadWordlist("static/adjectives.txt")
		if err != nil {
			return err
		}
		g.Adjectives = adjectives
	}
	if len(g.Nouns) == 0 {
		nouns, err := loadWordlist("static/nouns.txt")
		if err != nil {
			return err
		}
		g.Nouns = nouns
	}
	return nil
}

func loadWordlist(name string) ([]string, error) {
	f, err := wordlists.Open(name)
	if err != nil {
		return nil, err
	}
	defer f.Close()

	scanner := bufio.NewScanner(f)
	words := []string{}
	for scanner.Scan() {
		words = append(words, scanner.Text())
	}
	return words, scanner.Err()
}
