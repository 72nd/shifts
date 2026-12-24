package web

import (
	"fmt"
	"regexp"
	"testing"
)

// The export dialog reuses the help's example images; every preview it names must exist in both languages.
func TestExportPreviewImagesExist(t *testing.T) {
	js, err := content.ReadFile("static/js/export-modal.js")
	if err != nil {
		t.Fatal(err)
	}
	previews := regexp.MustCompile(`preview: '([^']+)'`).FindAllStringSubmatch(string(js), -1)
	if len(previews) == 0 {
		t.Fatal("no previews found in export-modal.js")
	}
	for _, m := range previews {
		for _, lang := range []string{"de", "en"} {
			path := fmt.Sprintf("docs/images/export-%s-%s.png", m[1], lang)
			if _, err := content.ReadFile(path); err != nil {
				t.Errorf("missing preview image %s", path)
			}
		}
	}
}
