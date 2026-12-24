package web

import (
	"net/http"
	"testing"

	"github.com/72nd/shifts/internal/model"
)

func TestPeopleBulk(t *testing.T) {
	e := newTestEnv(t)
	token, pw := e.createPlan()
	base := "/api/plans/" + token

	imp := func(people ...map[string]any) int {
		t.Helper()
		return e.do("POST", base+"/people/import", pw, map[string]any{"people": people}).Code
	}
	list := func() []model.PersonResponse {
		t.Helper()
		var people []model.PersonResponse
		decode(t, e.do("GET", base+"/people", pw, nil), &people)
		return people
	}

	if code := imp(map[string]any{"name": "Anna", "target_minutes": 120}, map[string]any{"name": "Ben"}); code != http.StatusOK {
		t.Fatalf("import: %d", code)
	}
	if code := imp(map[string]any{"name": "Anna", "target_minutes": 60, "reset_target": true}); code != http.StatusBadRequest {
		t.Errorf("target and reset together: %d", code)
	}
	if code := imp(map[string]any{"name": "Anna", "reset_target": true}); code != http.StatusOK {
		t.Fatalf("reset: %d", code)
	}
	for _, p := range list() {
		if p.TargetMinutes != nil {
			t.Errorf("%s still has a target", p.Name)
		}
	}

	wantStatus(t, e.do("POST", base+"/people/delete", "", map[string]any{"names": []string{"Anna"}}), http.StatusUnauthorized)
	rec := e.do("POST", base+"/people/delete", pw, map[string]any{"names": []string{"anna", "Nobody"}})
	wantStatus(t, rec, http.StatusOK)
	var resp model.PeopleDeleteResponse
	decode(t, rec, &resp)
	if got := list(); resp.Deleted != 1 || len(got) != 1 || got[0].Name != "Ben" {
		t.Errorf("deleted %d, left %+v", resp.Deleted, got)
	}
}
