package web

import (
	"net/http"
	"testing"
)

func TestShowHandoversSetting(t *testing.T) {
	e := newTestEnv(t)
	token, pw := e.createPlan()

	if !getPlan(t, e, token).ShowHandovers {
		t.Fatal("new plan has show_handovers = false")
	}

	wantStatus(t, e.do("PUT", "/api/plans/"+token, pw, planBody(map[string]any{"show_handovers": false})), http.StatusOK)
	if getPlan(t, e, token).ShowHandovers {
		t.Fatal("show_handovers not switched off")
	}

	// omitted leaves the switch unchanged
	wantStatus(t, e.do("PUT", "/api/plans/"+token, pw, planBody(nil)), http.StatusOK)
	if getPlan(t, e, token).ShowHandovers {
		t.Fatal("show_handovers changed by PUT without the field")
	}
}
