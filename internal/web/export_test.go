package web

import (
	"encoding/csv"
	"encoding/json"
	"net/http"
	"strings"
	"testing"
)

// containsStringValue reports whether s occurs as a JSON string value anywhere in the decoded document.
func containsStringValue(v any, s string) bool {
	switch x := v.(type) {
	case string:
		return x == s
	case []any:
		for _, e := range x {
			if containsStringValue(e, s) {
				return true
			}
		}
	case map[string]any:
		for _, e := range x {
			if containsStringValue(e, s) {
				return true
			}
		}
	}
	return false
}

func TestExportRequiresAdminAndContainsParticipants(t *testing.T) {
	e := newTestEnv(t)
	token, pw := e.createPlan()
	typeID := createType(t, e, token, pw)
	shiftID := createShift(t, e, token, pw, typeID, "2030-06-01T10:00:00", 3)
	wantStatus(t, signUp(e, token, shiftID, "Anna"), http.StatusOK)

	exportPath := "/api/plans/" + token + "/export"

	// Without or with a wrong admin token the export is refused
	wantStatus(t, e.do("GET", exportPath+"?format=json", "", nil), http.StatusUnauthorized)
	wantStatus(t, e.do("GET", exportPath+"?format=csv", "wrong-password", nil), http.StatusUnauthorized)

	// Unknown plan
	wantStatus(t, e.do("GET", "/api/plans/does-not-exist/export?format=json", pw, nil), http.StatusNotFound)

	// Unsupported format is a client error
	wantStatus(t, e.do("GET", exportPath+"?format=pdf", pw, nil), http.StatusBadRequest)

	t.Run("json", func(t *testing.T) {
		rec := e.do("GET", exportPath+"?format=json", pw, nil)
		wantStatus(t, rec, http.StatusOK)
		var doc any
		if err := json.Unmarshal(rec.Body.Bytes(), &doc); err != nil {
			t.Fatalf("export is not valid JSON: %v", err)
		}
		if !containsStringValue(doc, "Anna") {
			t.Errorf("participant name Anna not found in JSON export")
		}
	})

	t.Run("csv", func(t *testing.T) {
		rec := e.do("GET", exportPath+"?format=csv", pw, nil)
		wantStatus(t, rec, http.StatusOK)
		records, err := csv.NewReader(strings.NewReader(rec.Body.String())).ReadAll()
		if err != nil {
			t.Fatalf("export is not valid CSV: %v", err)
		}
		if len(records) < 2 {
			t.Fatalf("CSV has %d records, want header and one shift row", len(records))
		}
		if records[0][0] != "id" {
			t.Errorf("CSV header starts with %q, want \"id\"", records[0][0])
		}
		if !strings.Contains(rec.Body.String(), "Anna") {
			t.Errorf("participant name Anna not found in CSV export")
		}
	})

	t.Run("vacancies", func(t *testing.T) {
		rec := e.do("GET", exportPath+"?format=vacancies", pw, nil)
		wantStatus(t, rec, http.StatusOK)
		if strings.TrimSpace(rec.Body.String()) == "" {
			t.Error("vacancies export is empty")
		}
	})
}
