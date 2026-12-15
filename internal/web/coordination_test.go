package web

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/72nd/shifts/internal/model"
	"github.com/72nd/shifts/internal/validation"
)

// coordPlan creates a plan with the coordination switch on (new plans have it off).
func coordPlan(e *testEnv) (token, pw string) {
	e.t.Helper()
	token, pw = e.createPlan()
	setCoordination(e, token, pw, true)
	return token, pw
}

// setCoordination switches the coordination setting of a plan through the update endpoint.
func setCoordination(e *testEnv, token, pw string, on bool) {
	e.t.Helper()
	wantStatus(e.t, e.do("PUT", "/api/plans/"+token, pw, map[string]any{
		"title_en": "Test plan", "title_de": "Testplan",
		"start_date": "2030-06-01", "end_date": "2030-06-03",
		"coordination_enabled": on,
	}), http.StatusOK)
}

// coordApply sends an apply request for the coordination endpoint.
func coordApply(e *testEnv, token, pw string, body any) *httptest.ResponseRecorder {
	return e.do("POST", "/api/plans/"+token+"/coordination/apply", pw, body)
}

// coordDraftsPath returns the drafts collection path of a plan.
func coordDraftsPath(token string) string {
	return "/api/plans/" + token + "/coordination/drafts"
}

// coordDraftBody returns a valid draft request with one operation on the given shift.
func coordDraftBody(name string, shiftID int64) map[string]any {
	return map[string]any{
		"name": name,
		"ops": []map[string]any{
			{"shift_id": shiftID, "name": "Anna", "status": "assigned"},
		},
	}
}

func TestCoordinationRequiresAdminToken(t *testing.T) {
	type call struct {
		method string
		// path is built from the plan token
		path string
		body any
	}
	calls := []call{
		{"POST", "/coordination/apply", map[string]any{"ops": []map[string]any{{"shift_id": 1, "name": "Anna", "status": "assigned"}}}},
		{"GET", "/coordination/drafts", nil},
		{"POST", "/coordination/drafts", coordDraftBody("A", 1)},
		{"GET", "/coordination/drafts/1", nil},
		{"PUT", "/coordination/drafts/1", coordDraftBody("A", 1)},
		{"DELETE", "/coordination/drafts/1", nil},
	}
	for _, c := range calls {
		t.Run(c.method+" "+c.path, func(t *testing.T) {
			// A fresh plan per request: wrong passwords count against the plan's lockout
			e := newTestEnv(t)
			token, _ := coordPlan(e)
			path := "/api/plans/" + token + c.path
			wantStatus(t, e.do(c.method, path, "", c.body), http.StatusUnauthorized)

			token, _ = coordPlan(e)
			path = "/api/plans/" + token + c.path
			wantStatus(t, e.do(c.method, path, "wrong-password", c.body), http.StatusUnauthorized)
		})
	}
}

func TestCoordinationUnknownPlanIsNotFound(t *testing.T) {
	e := newTestEnv(t)
	_, pw := coordPlan(e)
	const missing = "no-such-token"
	draft := coordDraftBody("A", 1)

	cases := []struct {
		method, path string
		body         any
	}{
		{"POST", "/api/plans/" + missing + "/coordination/apply", map[string]any{"ops": []map[string]any{}, "lock": []int64{1}}},
		{"GET", coordDraftsPath(missing), nil},
		{"POST", coordDraftsPath(missing), draft},
		{"GET", coordDraftsPath(missing) + "/1", nil},
		{"PUT", coordDraftsPath(missing) + "/1", draft},
		{"DELETE", coordDraftsPath(missing) + "/1", nil},
	}
	for _, c := range cases {
		t.Run(c.method+" "+c.path, func(t *testing.T) {
			wantStatus(t, e.do(c.method, c.path, pw, c.body), http.StatusNotFound)
		})
	}
}

func TestCoordinationApplyValidation(t *testing.T) {
	e := newTestEnv(t)
	token, pw := coordPlan(e)
	typeID := createType(t, e, token, pw)
	shiftID := createShift(t, e, token, pw, typeID, "2030-06-01T10:00:00", -1)

	tooMany := make([]map[string]any, validation.MaxApplyOps+1)
	for i := range tooMany {
		tooMany[i] = map[string]any{"shift_id": shiftID, "name": "Anna", "status": "assigned"}
	}

	cases := []struct {
		name string
		body any
		want int
	}{
		{"empty request", map[string]any{"ops": []any{}, "lock": []any{}}, http.StatusBadRequest},
		{"unknown status", map[string]any{"ops": []map[string]any{{"shift_id": shiftID, "name": "Anna", "status": "accepted"}}}, http.StatusBadRequest},
		{"shift ID zero", map[string]any{"ops": []map[string]any{{"shift_id": 0, "name": "Anna", "status": "assigned"}}}, http.StatusBadRequest},
		{"empty name", map[string]any{"ops": []map[string]any{{"shift_id": shiftID, "name": "", "status": "assigned"}}}, http.StatusBadRequest},
		{"lock ID zero", map[string]any{"lock": []int64{0}}, http.StatusBadRequest},
		{"too many operations", map[string]any{"ops": tooMany}, http.StatusBadRequest},
		{"unknown shift", map[string]any{"ops": []map[string]any{{"shift_id": shiftID + 999, "name": "Anna", "status": "assigned"}}}, http.StatusNotFound},
		{"unknown shift in lock", map[string]any{"lock": []int64{shiftID + 999}}, http.StatusNotFound},
		{"body is not JSON", "{not json", http.StatusBadRequest},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			wantStatus(t, coordApply(e, token, pw, tc.body), tc.want)
		})
	}
	// None of the rejected requests changed anything
	if ps := participantsOf(t, e, token, shiftID); len(ps) != 0 {
		t.Errorf("participations after rejected requests: %+v", ps)
	}
}

func TestCoordinationApplyChangesStatus(t *testing.T) {
	e := newTestEnv(t)
	token, pw := coordPlan(e)
	typeID := createType(t, e, token, pw)
	shiftID := createShift(t, e, token, pw, typeID, "2030-06-01T10:00:00", -1)

	// Creating a participation reports it in "created"
	rec := coordApply(e, token, pw, map[string]any{"ops": []map[string]any{
		{"shift_id": shiftID, "name": "Anna", "status": "signed_up"},
	}})
	wantStatus(t, rec, http.StatusOK)
	var resp model.CoordinationApplyResponse
	decode(t, rec, &resp)
	if resp.Applied != 1 || len(resp.Created) != 1 || resp.Created[0].Name != "Anna" || resp.Created[0].ShiftID != shiftID || resp.Created[0].ParticipantID == 0 {
		t.Fatalf("response = %s", rec.Body.String())
	}
	if !hasName(participantsOf(t, e, token, shiftID), "Anna") {
		t.Fatal("Anna not listed after apply")
	}

	// Changing the status of an existing participation creates nothing new
	rec = coordApply(e, token, pw, map[string]any{"ops": []map[string]any{
		{"shift_id": shiftID, "name": "Anna", "status": "assigned"},
	}})
	wantStatus(t, rec, http.StatusOK)
	decode(t, rec, &resp)
	if resp.Applied != 1 || len(resp.Created) != 0 {
		t.Errorf("response = %s, want applied 1 and no created", rec.Body.String())
	}

	// Remove deletes the participation again
	wantStatus(t, coordApply(e, token, pw, map[string]any{"ops": []map[string]any{
		{"shift_id": shiftID, "name": "Anna", "status": "remove"},
	}}), http.StatusOK)
	if hasName(participantsOf(t, e, token, shiftID), "Anna") {
		t.Fatal("Anna still listed after remove")
	}
}

func TestCoordinationApplyIsAtomic(t *testing.T) {
	e := newTestEnv(t)
	token, pw := coordPlan(e)
	typeID := createType(t, e, token, pw)
	shiftID := createShift(t, e, token, pw, typeID, "2030-06-01T10:00:00", -1)

	rec := coordApply(e, token, pw, map[string]any{
		"ops": []map[string]any{
			{"shift_id": shiftID, "name": "Anna", "status": "assigned"},
			{"shift_id": shiftID + 999, "name": "Ben", "status": "assigned"},
		},
		"lock": []int64{shiftID},
	})
	wantStatus(t, rec, http.StatusNotFound)
	if hasName(participantsOf(t, e, token, shiftID), "Anna") {
		t.Fatal("Anna was written although the batch failed")
	}
	wantStatus(t, signUp(e, token, shiftID, "Carl"), http.StatusOK)
}

func TestCoordinationApplyLockBlocksSignUp(t *testing.T) {
	e := newTestEnv(t)
	token, pw := coordPlan(e)
	typeID := createType(t, e, token, pw)
	shiftID := createShift(t, e, token, pw, typeID, "2030-06-01T10:00:00", -1)

	wantStatus(t, coordApply(e, token, pw, map[string]any{"lock": []int64{shiftID}}), http.StatusOK)
	wantStatus(t, signUp(e, token, shiftID, "Anna"), http.StatusForbidden)
}

func TestCoordinationDeclinedParticipant(t *testing.T) {
	e := newTestEnv(t)
	token, pw := coordPlan(e)
	typeID := createType(t, e, token, pw)
	// Capacity 1
	shiftID := createShift(t, e, token, pw, typeID, "2030-06-01T10:00:00", 1)

	wantStatus(t, coordApply(e, token, pw, map[string]any{"ops": []map[string]any{
		{"shift_id": shiftID, "name": "Anna", "status": "declined"},
	}}), http.StatusOK)

	// Declined people cannot sign up themselves
	rec := signUp(e, token, shiftID, "anna")
	wantStatus(t, rec, http.StatusConflict)
	if c := errorCode(rec); c != "participant_declined" {
		t.Errorf("error code = %q, want participant_declined", c)
	}

	// The declined person does not take the place
	wantStatus(t, signUp(e, token, shiftID, "Ben"), http.StatusOK)
	wantStatus(t, signUp(e, token, shiftID, "Carl"), http.StatusConflict)
}

func TestCoordinationDraftCRUD(t *testing.T) {
	e := newTestEnv(t)
	token, pw := coordPlan(e)
	typeID := createType(t, e, token, pw)
	shiftID := createShift(t, e, token, pw, typeID, "2030-06-01T10:00:00", -1)
	drafts := coordDraftsPath(token)

	// Create
	rec := e.do("POST", drafts, pw, coordDraftBody("Variant A", shiftID))
	wantStatus(t, rec, http.StatusOK)
	var created model.CoordinationDraft
	decode(t, rec, &created)
	if created.ID == 0 || created.Name != "Variant A" || created.OpCount != 1 || len(created.Ops) != 1 || created.AppliedAt != nil {
		t.Fatalf("created = %s", rec.Body.String())
	}
	id := itoa(created.ID)

	// List has the summary without operations
	rec = e.do("GET", drafts, pw, nil)
	wantStatus(t, rec, http.StatusOK)
	var list []map[string]any
	decode(t, rec, &list)
	if len(list) != 1 || list[0]["op_count"] != float64(1) {
		t.Fatalf("list = %s", rec.Body.String())
	}
	if _, has := list[0]["ops"]; has {
		t.Errorf("list entry contains ops: %s", rec.Body.String())
	}

	// Get returns the operations
	rec = e.do("GET", drafts+"/"+id, pw, nil)
	wantStatus(t, rec, http.StatusOK)
	var got model.CoordinationDraft
	decode(t, rec, &got)
	if got.Name != "Variant A" || len(got.Ops) != 1 || got.Ops[0].Name != "Anna" || got.Ops[0].Status != "assigned" {
		t.Errorf("get = %s", rec.Body.String())
	}

	// Update replaces name and operations
	rec = e.do("PUT", drafts+"/"+id, pw, map[string]any{"name": "Variant B", "ops": []any{}})
	wantStatus(t, rec, http.StatusOK)
	decode(t, rec, &got)
	if got.Name != "Variant B" || got.OpCount != 0 || got.Ops == nil {
		t.Errorf("updated = %s", rec.Body.String())
	}

	// Marking as applied sets applied_at
	rec = e.do("PUT", drafts+"/"+id, pw, map[string]any{"name": "Variant B", "ops": []any{}, "applied": true})
	wantStatus(t, rec, http.StatusOK)
	decode(t, rec, &got)
	if got.AppliedAt == nil {
		t.Errorf("applied_at not set: %s", rec.Body.String())
	}

	// Delete, then the variant is gone
	wantStatus(t, e.do("DELETE", drafts+"/"+id, pw, nil), http.StatusNoContent)
	wantStatus(t, e.do("GET", drafts+"/"+id, pw, nil), http.StatusNotFound)
	wantStatus(t, e.do("DELETE", drafts+"/"+id, pw, nil), http.StatusNotFound)
	wantStatus(t, e.do("PUT", drafts+"/"+id, pw, map[string]any{"name": "X"}), http.StatusNotFound)
}

func TestCoordinationDraftValidation(t *testing.T) {
	e := newTestEnv(t)
	token, pw := coordPlan(e)
	drafts := coordDraftsPath(token)

	cases := []struct {
		name string
		body any
		want int
	}{
		{"empty name", map[string]any{"name": ""}, http.StatusBadRequest},
		{"name over 80 characters", map[string]any{"name": strings.Repeat("x", 81)}, http.StatusBadRequest},
		{"unknown status", map[string]any{"name": "A", "ops": []map[string]any{{"shift_id": 1, "name": "Anna", "status": "bogus"}}}, http.StatusBadRequest},
		{"body is not JSON", "[", http.StatusBadRequest},
	}
	for _, tc := range cases {
		t.Run("create "+tc.name, func(t *testing.T) {
			wantStatus(t, e.do("POST", drafts, pw, tc.body), tc.want)
		})
	}

	// Name at the limit is accepted
	wantStatus(t, e.do("POST", drafts, pw, map[string]any{"name": strings.Repeat("x", 80)}), http.StatusOK)
	// Update validates the same way
	rec := e.do("POST", drafts, pw, map[string]any{"name": "A"})
	wantStatus(t, rec, http.StatusOK)
	var d model.CoordinationDraft
	decode(t, rec, &d)
	wantStatus(t, e.do("PUT", drafts+"/"+itoa(d.ID), pw, map[string]any{"name": ""}), http.StatusBadRequest)
}

func TestCoordinationDraftIDErrors(t *testing.T) {
	e := newTestEnv(t)
	token, pw := coordPlan(e)
	drafts := coordDraftsPath(token)

	wantStatus(t, e.do("GET", drafts+"/abc", pw, nil), http.StatusBadRequest)
	wantStatus(t, e.do("PUT", drafts+"/abc", pw, map[string]any{"name": "A"}), http.StatusBadRequest)
	wantStatus(t, e.do("DELETE", drafts+"/abc", pw, nil), http.StatusBadRequest)
	wantStatus(t, e.do("GET", drafts+"/777", pw, nil), http.StatusNotFound)
}

func TestCoordinationDraftsBelongToPlan(t *testing.T) {
	e := newTestEnv(t)
	tokenA, pwA := coordPlan(e)
	tokenB, pwB := coordPlan(e)

	rec := e.do("POST", coordDraftsPath(tokenA), pwA, map[string]any{"name": "A"})
	wantStatus(t, rec, http.StatusOK)
	var d model.CoordinationDraft
	decode(t, rec, &d)
	id := itoa(d.ID)

	// Plan B cannot read, change or delete the variant of plan A
	wantStatus(t, e.do("GET", coordDraftsPath(tokenB)+"/"+id, pwB, nil), http.StatusNotFound)
	wantStatus(t, e.do("PUT", coordDraftsPath(tokenB)+"/"+id, pwB, map[string]any{"name": "X"}), http.StatusNotFound)
	wantStatus(t, e.do("DELETE", coordDraftsPath(tokenB)+"/"+id, pwB, nil), http.StatusNotFound)

	// And the admin password of plan B does not open plan A
	wantStatus(t, e.do("GET", coordDraftsPath(tokenA), pwB, nil), http.StatusUnauthorized)

	var list []model.CoordinationDraftSummary
	rec = e.do("GET", coordDraftsPath(tokenB), pwB, nil)
	wantStatus(t, rec, http.StatusOK)
	decode(t, rec, &list)
	if len(list) != 0 {
		t.Errorf("plan B lists %d variants of plan A", len(list))
	}
}

func TestCoordinationDraftLimit(t *testing.T) {
	e := newTestEnv(t)
	token, pw := coordPlan(e)
	drafts := coordDraftsPath(token)

	for i := 0; i < 50; i++ {
		wantStatus(t, e.do("POST", drafts, pw, map[string]any{"name": "V"}), http.StatusOK)
	}
	rec := e.do("POST", drafts, pw, map[string]any{"name": "one too many"})
	wantStatus(t, rec, http.StatusConflict)
	if c := errorCode(rec); c != "limit_reached" {
		t.Errorf("error code = %q, want limit_reached", c)
	}
}

// With the switch off the coordination endpoints that change data answer 409 coordination_disabled;
// reading and deleting variants stays possible. Switching on makes them work again.
func TestCoordinationDisabledPlan(t *testing.T) {
	e := newTestEnv(t)
	token, pw := e.createPlan()

	rec := e.do("GET", "/api/plans/"+token, "", nil)
	wantStatus(t, rec, http.StatusOK)
	var plan model.ShiftPlanResponse
	decode(t, rec, &plan)
	if plan.CoordinationEnabled {
		t.Fatal("new plan has coordination_enabled = true")
	}

	typeID := createType(t, e, token, pw)
	shiftID := createShift(t, e, token, pw, typeID, "2030-06-01T10:00:00", -1)
	apply := map[string]any{"ops": []map[string]any{{"shift_id": shiftID, "name": "Anna", "status": "assigned"}}}

	refused := map[string]*httptest.ResponseRecorder{
		"apply":        coordApply(e, token, pw, apply),
		"create draft": e.do("POST", coordDraftsPath(token), pw, coordDraftBody("A", shiftID)),
		"update draft": e.do("PUT", coordDraftsPath(token)+"/1", pw, coordDraftBody("A", shiftID)),
	}
	for name, rec := range refused {
		wantStatus(t, rec, http.StatusConflict)
		if c := errorCode(rec); c != "coordination_disabled" {
			t.Errorf("%s: error code = %q, want coordination_disabled", name, c)
		}
	}
	wantStatus(t, e.do("GET", coordDraftsPath(token), pw, nil), http.StatusOK)

	setCoordination(e, token, pw, true)
	wantStatus(t, coordApply(e, token, pw, apply), http.StatusOK)
	wantStatus(t, e.do("POST", coordDraftsPath(token), pw, coordDraftBody("A", shiftID)), http.StatusOK)
}

// A variant that names a shift of another plan is refused with 400 invalid_input.
func TestCoordinationDraftRejectsForeignShift(t *testing.T) {
	e := newTestEnv(t)
	token, pw := coordPlan(e)
	otherToken, otherPw := coordPlan(e)
	foreign := createShift(t, e, otherToken, otherPw, createType(t, e, otherToken, otherPw), "2030-06-01T10:00:00", -1)

	rec := e.do("POST", coordDraftsPath(token), pw, coordDraftBody("A", foreign))
	wantStatus(t, rec, http.StatusBadRequest)
	if c := errorCode(rec); c != "invalid_input" {
		t.Errorf("error code = %q, want invalid_input", c)
	}
}
