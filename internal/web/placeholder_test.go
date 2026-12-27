package web

import (
	"net/http"
	"testing"
)

// A shift with 0 places is a placeholder: it can be stored, but nobody can be signed up or assigned.
func TestPlaceholderShift(t *testing.T) {
	e := newTestEnv(t)
	token, pw := e.createPlan()

	rec := e.do("POST", "/api/plans/"+token+"/types", pw, map[string]any{"title_de": "Bar", "title_en": "Bar"})
	wantStatus(t, rec, http.StatusOK)
	var st struct {
		ID int64 `json:"id"`
	}
	decode(t, rec, &st)

	body := map[string]any{"type_id": st.ID, "start_time": "2030-06-01T10:00:00", "duration": 60}
	// A missing number of places must not silently create a placeholder
	wantStatus(t, e.do("POST", "/api/plans/"+token+"/shifts", pw, body), http.StatusBadRequest)
	wantStatus(t, e.do("POST", "/api/plans/"+token+"/shifts/batch", pw, map[string]any{"shifts": []any{body}}), http.StatusBadRequest)

	id := createShift(t, e, token, pw, st.ID, "2030-06-01T10:00:00", 0)
	wantStatus(t, e.do("PUT", "/api/plans/"+token+"/shifts/"+itoa(id), pw, body), http.StatusBadRequest)

	join := "/api/plans/" + token + "/shifts/" + itoa(id) + "/participants"
	wantStatus(t, e.do("POST", join, "", map[string]any{"name": "Anna"}), http.StatusConflict)
	wantStatus(t, e.do("POST", join, pw, map[string]any{"name": "Anna"}), http.StatusConflict)

	ops := map[string]any{"ops": []any{map[string]any{"shift_id": id, "name": "Anna", "status": "assigned"}}}
	wantStatus(t, e.do("POST", "/api/plans/"+token+"/coordination/apply", pw, ops), http.StatusConflict)
}
