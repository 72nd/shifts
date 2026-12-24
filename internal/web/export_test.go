package web

import (
	"encoding/csv"
	"encoding/json"
	"net/http"
	"strconv"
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

func TestJSONExportContainsFieldsAndPeopleButPersonalDoesNot(t *testing.T) {
	e := newTestEnv(t)
	token, pw := e.createPlan()
	typeID := createType(t, e, token, pw)
	shiftID := createShift(t, e, token, pw, typeID, "2030-06-01T10:00:00", 3)
	wantStatus(t, signUp(e, token, shiftID, "Anna"), http.StatusOK)

	rec := e.do("POST", "/api/plans/"+token+"/fields", pw, map[string]any{
		"label_de": "Erfahrung", "label_en": "Experience", "kind": "choice", "editable_by": "admin",
		"options": []map[string]string{{"de": "Neu", "en": "New"}, {"de": "Profi", "en": "Pro"}},
	})
	wantStatus(t, rec, http.StatusOK)
	var field struct {
		ID      int64 `json:"id"`
		Options []struct {
			ID string `json:"id"`
		} `json:"options"`
	}
	decode(t, rec, &field)
	fieldKey := strconv.FormatInt(field.ID, 10)

	wantStatus(t, e.do("PUT", "/api/plans/"+token+"/people", pw, map[string]any{
		"name": "Anna", "target_minutes": 600, "prefers_long_days": true,
		"available_from": "2030-06-01T08:00:00",
		"values":         map[string]any{fieldKey: field.Options[1].ID},
	}), http.StatusOK)

	rec = e.do("GET", "/api/plans/"+token+"/export?format=json", pw, nil)
	wantStatus(t, rec, http.StatusOK)
	var doc struct {
		Fields []struct {
			ID      int64  `json:"id"`
			LabelEN string `json:"label_en"`
			Kind    string `json:"kind"`
			Options []struct {
				ID string `json:"id"`
				EN string `json:"en"`
			} `json:"options"`
			EditableBy string `json:"editable_by"`
		} `json:"fields"`
		People []struct {
			Name            string         `json:"name"`
			AvailableFrom   string         `json:"available_from"`
			TargetMinutes   *int           `json:"target_minutes"`
			PrefersLongDays bool           `json:"prefers_long_days"`
			Values          map[string]any `json:"values"`
		} `json:"people"`
	}
	decode(t, rec, &doc)
	if len(doc.Fields) != 1 || doc.Fields[0].ID != field.ID || doc.Fields[0].Kind != "choice" ||
		doc.Fields[0].LabelEN != "Experience" || doc.Fields[0].EditableBy != "admin" || len(doc.Fields[0].Options) != 2 {
		t.Fatalf("fields = %+v", doc.Fields)
	}
	if len(doc.People) != 1 {
		t.Fatalf("people = %+v", doc.People)
	}
	p := doc.People[0]
	if p.Name != "Anna" || p.TargetMinutes == nil || *p.TargetMinutes != 600 || !p.PrefersLongDays ||
		p.AvailableFrom != "2030-06-01T08:00:00" || p.Values[fieldKey] != field.Options[1].ID {
		t.Errorf("person = %+v", p)
	}

	// The personal plan needs no admin login and must not carry other people's data
	rec = e.do("GET", "/api/plans/"+token+"/personal?name=Anna", "", nil)
	wantStatus(t, rec, http.StatusOK)
	var personal map[string]any
	decode(t, rec, &personal)
	if _, ok := personal["people"]; ok {
		t.Error("personal export contains people")
	}
	if _, ok := personal["fields"]; ok {
		t.Error("personal export contains fields")
	}

	// It carries the program (which is open anyway), so the PDF can list what runs during a shift.
	wantStatus(t, e.do("POST", "/api/plans/"+token+"/program", pw, map[string]any{
		"title_en": "Opening", "start_time": "2030-06-01T10:00", "duration": 30, "type_ids": []int64{typeID},
	}), http.StatusOK)
	rec = e.do("GET", "/api/plans/"+token+"/personal?name=Anna", "", nil)
	wantStatus(t, rec, http.StatusOK)
	var withProgram struct {
		Program []struct {
			TitleEN string `json:"title_en"`
		} `json:"program"`
	}
	decode(t, rec, &withProgram)
	if len(withProgram.Program) != 1 || withProgram.Program[0].TitleEN != "Opening" {
		t.Errorf("personal program = %+v", withProgram.Program)
	}
}
