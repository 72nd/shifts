package web

import "testing"

func TestCreatePlanSmoke(t *testing.T) {
	e := newTestEnv(t)
	token, pw := e.createPlan()
	if token == "" || pw == "" {
		t.Fatalf("empty token or password: %q %q", token, pw)
	}
}
