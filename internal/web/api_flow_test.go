package web

import (
	"net/http"
	"net/http/httptest"
	"strconv"
	"strings"
	"testing"

	"github.com/72nd/shifts/internal/model"
)

// Shared helpers for the API flow tests. Plan dates come from createPlan (2030-06-01..03).

// createType creates a shift type through the admin API and returns its ID.
func createType(t *testing.T, e *testEnv, token, pw string) int64 {
	t.Helper()
	rec := e.do("POST", "/api/plans/"+token+"/types", pw, map[string]any{
		"title_de": "Theke",
		"title_en": "Bar",
	})
	wantStatus(t, rec, http.StatusOK)
	var resp model.ShiftTypeResponse
	decode(t, rec, &resp)
	if resp.ID == 0 {
		t.Fatalf("shift type without ID: %s", rec.Body.String())
	}
	return resp.ID
}

// createShift creates a shift through the admin API and returns its ID.
func createShift(t *testing.T, e *testEnv, token, pw string, typeID int64, start string, required int) int64 {
	t.Helper()
	rec := e.do("POST", "/api/plans/"+token+"/shifts", pw, map[string]any{
		"type_id":    typeID,
		"start_time": start,
		"duration":   120,
		"required":   required,
	})
	wantStatus(t, rec, http.StatusOK)
	var resp model.ShiftResponse
	decode(t, rec, &resp)
	if resp.ID == 0 {
		t.Fatalf("shift without ID: %s", rec.Body.String())
	}
	return resp.ID
}

// signUp sends a participant sign-up without admin token.
func signUp(e *testEnv, token string, shiftID int64, name string) *httptest.ResponseRecorder {
	return e.do("POST", participantsPath(token, shiftID), "", map[string]any{"name": name})
}

// participantsPath returns the participants collection path of a shift.
func participantsPath(token string, shiftID int64) string {
	return "/api/plans/" + token + "/shifts/" + itoa(shiftID) + "/participants"
}

// participantsOf returns the participants of one shift as listed by the public types endpoint.
func participantsOf(t *testing.T, e *testEnv, token string, shiftID int64) []model.ParticipantResponse {
	t.Helper()
	rec := e.do("GET", "/api/plans/"+token+"/types", "", nil)
	wantStatus(t, rec, http.StatusOK)
	var types []model.ShiftTypeResponse
	decode(t, rec, &types)
	for _, st := range types {
		for _, s := range st.Shifts {
			if s.ID == shiftID {
				return s.Participants
			}
		}
	}
	t.Fatalf("shift %d not found in types response", shiftID)
	return nil
}

// hasName reports whether a participant list contains the given name.
func hasName(ps []model.ParticipantResponse, name string) bool {
	for _, p := range ps {
		if p.Name == name {
			return true
		}
	}
	return false
}

// errorCode returns the error code prefix of a plain-text error body ("code: message").
func errorCode(rec *httptest.ResponseRecorder) string {
	code, _, _ := strings.Cut(rec.Body.String(), ":")
	return strings.TrimSpace(code)
}

// itoa formats an int64 for a URL path.
func itoa(n int64) string {
	return strconv.FormatInt(n, 10)
}

func TestPlanLifecycleReadAndUnknownToken(t *testing.T) {
	e := newTestEnv(t)
	token, pw := e.createPlan()
	if pw == "" {
		t.Fatal("no admin password returned")
	}

	rec := e.do("GET", "/api/plans/"+token, "", nil)
	wantStatus(t, rec, http.StatusOK)
	var plan model.ShiftPlanResponse
	decode(t, rec, &plan)
	if plan.Token != token {
		t.Errorf("token = %q, want %q", plan.Token, token)
	}
	if plan.TitleEN != "Test plan" {
		t.Errorf("title_en = %q, want %q", plan.TitleEN, "Test plan")
	}
	if plan.StartDate.Format("2006-01-02") != "2030-06-01" || plan.EndDate.Format("2006-01-02") != "2030-06-03" {
		t.Errorf("dates = %s..%s, want 2030-06-01..2030-06-03", plan.StartDate.Format("2006-01-02"), plan.EndDate.Format("2006-01-02"))
	}

	wantStatus(t, e.do("GET", "/api/plans/does-not-exist", "", nil), http.StatusNotFound)
}

func TestShiftTypeAndShiftCreation(t *testing.T) {
	e := newTestEnv(t)
	token, pw := e.createPlan()

	typeID := createType(t, e, token, pw)
	shiftID := createShift(t, e, token, pw, typeID, "2030-06-01T10:00:00", 2)

	// Shift is listed under its type
	rec := e.do("GET", "/api/plans/"+token+"/types", "", nil)
	wantStatus(t, rec, http.StatusOK)
	var types []model.ShiftTypeResponse
	decode(t, rec, &types)
	found := false
	for _, st := range types {
		if st.ID != typeID {
			continue
		}
		for _, s := range st.Shifts {
			if s.ID == shiftID {
				found = true
				if s.StartTime.Format(model.DateTimeLayout) != "2030-06-01T10:00:00" {
					t.Errorf("start_time = %s, want 2030-06-01T10:00:00", s.StartTime.Format(model.DateTimeLayout))
				}
				if s.Required != 2 {
					t.Errorf("required = %d, want 2", s.Required)
				}
			}
		}
	}
	if !found {
		t.Fatalf("created shift %d not listed under type %d", shiftID, typeID)
	}

	// Times with an offset or Z are rejected: the plan is in local time without zone
	for _, bad := range []string{"2030-06-01T10:00:00Z", "2030-06-01T10:00:00+02:00"} {
		rec := e.do("POST", "/api/plans/"+token+"/shifts", pw, map[string]any{
			"type_id":    typeID,
			"start_time": bad,
			"duration":   60,
			"required":   1,
		})
		wantStatus(t, rec, http.StatusBadRequest)
	}

	// Admin routes need the admin token: missing -> 401, wrong -> 401
	body := map[string]any{"type_id": typeID, "start_time": "2030-06-02T10:00:00", "duration": 60, "required": 1}
	wantStatus(t, e.do("POST", "/api/plans/"+token+"/shifts", "", body), http.StatusUnauthorized)
	wantStatus(t, e.do("POST", "/api/plans/"+token+"/shifts", "wrong-password", body), http.StatusUnauthorized)
	wantStatus(t, e.do("POST", "/api/plans/"+token+"/types", "", map[string]any{"title_de": "X", "title_en": "X"}), http.StatusUnauthorized)
}

func TestParticipantSignUpAndRemoval(t *testing.T) {
	e := newTestEnv(t)
	token, pw := e.createPlan()
	typeID := createType(t, e, token, pw)
	// Capacity 1: a second person must be refused
	shiftID := createShift(t, e, token, pw, typeID, "2030-06-01T10:00:00", 1)

	rec := signUp(e, token, shiftID, "Anna")
	wantStatus(t, rec, http.StatusOK)
	var added model.ParticipantResponse
	decode(t, rec, &added)
	if added.ID == 0 || added.Name != "Anna" {
		t.Fatalf("unexpected participant response: %s", rec.Body.String())
	}

	if ps := participantsOf(t, e, token, shiftID); !hasName(ps, "Anna") {
		t.Fatalf("Anna not listed in plan: %+v", ps)
	}

	// Same name, different case: duplicate
	rec = signUp(e, token, shiftID, "anna")
	wantStatus(t, rec, http.StatusConflict)
	if c := errorCode(rec); c != "duplicate_name" {
		t.Errorf("error code = %q, want duplicate_name", c)
	}

	// The shift is full after the first sign-up: another person is refused
	rec = signUp(e, token, shiftID, "Ben")
	wantStatus(t, rec, http.StatusConflict)
	if c := errorCode(rec); c != "shift_full" {
		t.Errorf("error code = %q, want shift_full", c)
	}

	// Sign-up for a shift of another plan or an unknown shift is not found
	wantStatus(t, signUp(e, token, shiftID+999, "Carl"), http.StatusNotFound)

	// Removing Anna frees the place
	wantStatus(t, e.do("DELETE", participantsPath(token, shiftID)+"/"+itoa(added.ID), "", nil), http.StatusNoContent)
	if ps := participantsOf(t, e, token, shiftID); hasName(ps, "Anna") {
		t.Fatalf("Anna still listed after removal: %+v", ps)
	}
	wantStatus(t, signUp(e, token, shiftID, "Ben"), http.StatusOK)
}

func TestLockedShiftBlocksSignUpUntilUnlocked(t *testing.T) {
	e := newTestEnv(t)
	token, pw := e.createPlan()
	typeID := createType(t, e, token, pw)
	shiftID := createShift(t, e, token, pw, typeID, "2030-06-01T10:00:00", -1)

	wantStatus(t, e.do("POST", "/api/plans/"+token+"/shifts/"+itoa(shiftID)+"/lock", pw, nil), http.StatusNoContent)

	// Participants are refused on a locked shift
	rec := signUp(e, token, shiftID, "Anna")
	wantStatus(t, rec, http.StatusForbidden)
	if c := errorCode(rec); c != "unauthorized" {
		t.Errorf("error code = %q, want unauthorized", c)
	}
	if ps := participantsOf(t, e, token, shiftID); hasName(ps, "Anna") {
		t.Fatal("participant was added to a locked shift")
	}

	wantStatus(t, e.do("POST", "/api/plans/"+token+"/shifts/"+itoa(shiftID)+"/unlock", pw, nil), http.StatusNoContent)
	wantStatus(t, signUp(e, token, shiftID, "Anna"), http.StatusOK)
	if ps := participantsOf(t, e, token, shiftID); !hasName(ps, "Anna") {
		t.Fatal("Anna not listed after unlock")
	}
}

func TestDeletePlanThenNotFound(t *testing.T) {
	e := newTestEnv(t)
	token, pw := e.createPlan()

	wantStatus(t, e.do("DELETE", "/api/plans/"+token, "", nil), http.StatusUnauthorized)
	wantStatus(t, e.do("DELETE", "/api/plans/"+token, "wrong-password", nil), http.StatusUnauthorized)
	wantStatus(t, e.do("DELETE", "/api/plans/"+token, pw, nil), http.StatusNoContent)

	wantStatus(t, e.do("GET", "/api/plans/"+token, "", nil), http.StatusNotFound)
	wantStatus(t, e.do("GET", "/api/plans/"+token+"/types", "", nil), http.StatusNotFound)
}
