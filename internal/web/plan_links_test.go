package web

import (
	"net/http"
	"testing"

	"github.com/72nd/shifts/internal/db"
	"github.com/72nd/shifts/internal/model"
)

func planBody(extra map[string]any) map[string]any {
	body := map[string]any{
		"title_en": "Test plan", "start_date": "2030-06-01", "end_date": "2030-06-03",
		"is_multilingual": false, "day_boundary_time": "00:00",
	}
	for k, v := range extra {
		body[k] = v
	}
	return body
}

func getPlan(t *testing.T, e *testEnv, token string) model.ShiftPlanResponse {
	t.Helper()
	rec := e.do("GET", "/api/plans/"+token, "", nil)
	wantStatus(t, rec, http.StatusOK)
	var p model.ShiftPlanResponse
	decode(t, rec, &p)
	return p
}

func TestPlanLinksAPI(t *testing.T) {
	e := newTestEnv(t)
	token, pw := e.createPlan()

	if p := getPlan(t, e, token); p.Links == nil || len(p.Links) != 0 {
		t.Fatalf("new plan links = %#v, want []", p.Links)
	}

	links := []map[string]any{
		{"label_en": "Site map", "url": "https://example.org/map"},
		{"label_en": "Mail", "url": "mailto:orga@example.org"},
	}
	rec := e.do("PUT", "/api/plans/"+token, pw, planBody(map[string]any{"links": links}))
	wantStatus(t, rec, http.StatusOK)
	var put model.ShiftPlanResponse
	decode(t, rec, &put)
	if len(put.Links) != 2 || put.Links[1].URL != "mailto:orga@example.org" {
		t.Fatalf("PUT response links = %+v", put.Links)
	}
	if p := getPlan(t, e, token); len(p.Links) != 2 || p.Links[0].LabelEN != "Site map" {
		t.Fatalf("GET links = %+v", p.Links)
	}

	// omitted and null leave the links unchanged
	wantStatus(t, e.do("PUT", "/api/plans/"+token, pw, planBody(nil)), http.StatusOK)
	wantStatus(t, e.do("PUT", "/api/plans/"+token, pw, planBody(map[string]any{"links": nil})), http.StatusOK)
	if p := getPlan(t, e, token); len(p.Links) != 2 {
		t.Fatalf("links changed by PUT without links: %+v", p.Links)
	}

	// invalid link: 400, stored links unchanged
	wantStatus(t, e.do("PUT", "/api/plans/"+token, pw, planBody(map[string]any{
		"links": []map[string]any{{"label_en": "x", "url": "javascript:alert(1)"}},
	})), http.StatusBadRequest)
	if p := getPlan(t, e, token); len(p.Links) != 2 {
		t.Fatalf("links changed by invalid PUT: %+v", p.Links)
	}

	// no admin password: rejected
	if rec := e.do("PUT", "/api/plans/"+token, "", planBody(map[string]any{"links": []map[string]any{}})); rec.Code == http.StatusOK {
		t.Fatal("PUT without admin password succeeded")
	}

	// export contains the links
	rec = e.do("GET", "/api/plans/"+token+"/export?format=json", pw, nil)
	wantStatus(t, rec, http.StatusOK)
	var exp struct {
		Plan struct{ Links []db.PlanLink }
	}
	decode(t, rec, &exp)
	if len(exp.Plan.Links) != 2 {
		t.Fatalf("export links = %+v", exp.Plan.Links)
	}

	// [] clears
	wantStatus(t, e.do("PUT", "/api/plans/"+token, pw, planBody(map[string]any{"links": []map[string]any{}})), http.StatusOK)
	if p := getPlan(t, e, token); len(p.Links) != 0 {
		t.Fatalf("links after []: %+v", p.Links)
	}

	// create with links
	rec = e.do("POST", "/api/plans", "", planBody(map[string]any{"links": links}))
	wantStatus(t, rec, http.StatusOK)
	var created struct{ Token string }
	decode(t, rec, &created)
	if p := getPlan(t, e, created.Token); len(p.Links) != 2 {
		t.Fatalf("created plan links = %+v", p.Links)
	}
}

func TestPlanHasInfo(t *testing.T) {
	de := "Beschreibung"
	empty := ""
	tests := []struct {
		name string
		plan db.ShiftPlan
		want bool
	}{
		{"nothing", db.ShiftPlan{}, false},
		{"empty de", db.ShiftPlan{DescriptionDE: &empty}, false},
		{"description en", db.ShiftPlan{DescriptionEN: "x"}, true},
		{"description de", db.ShiftPlan{DescriptionDE: &de}, true},
		{"collaborative", db.ShiftPlan{CollaborativeMode: true}, true},
		{"links", db.ShiftPlan{Links: []db.PlanLink{{LabelEN: "a", URL: "https://x.org"}}}, true},
	}
	for _, c := range tests {
		if got := planHasInfo(&c.plan); got != c.want {
			t.Errorf("%s: HasInfo = %v, want %v", c.name, got, c.want)
		}
	}
}
