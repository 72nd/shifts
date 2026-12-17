package web

import (
	"bytes"
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"testing"

	"github.com/72nd/shifts/internal/db"
)

// testEnv is a server on a fresh temporary database. Requests go straight to the router
// (no network), the DB is closed when the test ends.
type testEnv struct {
	t      *testing.T
	server *Server
}

// newTestEnv builds a server with a throwaway SQLite file (migrations included), no rate limits.
func newTestEnv(t *testing.T) *testEnv {
	t.Helper()
	return newTestEnvAuth(t, AuthProxyConfig{})
}

// newTestEnvAuth is newTestEnv behind an auth proxy configuration.
func newTestEnvAuth(t *testing.T, auth AuthProxyConfig) *testEnv {
	t.Helper()
	logger := slog.New(slog.NewTextHandler(io.Discard, nil))
	database, err := db.New(filepath.Join(t.TempDir(), "test.db"), logger)
	if err != nil {
		t.Fatalf("open db: %v", err)
	}
	t.Cleanup(func() { database.Close() })
	s, err := NewServer(database, logger, "list", "Europe/Berlin", false, auth, Limits{})
	if err != nil {
		t.Fatalf("new server: %v", err)
	}
	return &testEnv{t: t, server: s}
}

// do sends a JSON request (body may be nil) and returns the recorded response.
// adminPassword is sent as X-Admin-Token when not empty.
func (e *testEnv) do(method, path, adminPassword string, body any) *httptest.ResponseRecorder {
	e.t.Helper()
	return e.doAs("", method, path, adminPassword, body)
}

// doAs is do with the user header of an auth proxy (X-User) set to user when it is not empty.
func (e *testEnv) doAs(user, method, path, adminPassword string, body any) *httptest.ResponseRecorder {
	e.t.Helper()
	var rd io.Reader
	if body != nil {
		b, err := json.Marshal(body)
		if err != nil {
			e.t.Fatalf("marshal body: %v", err)
		}
		rd = bytes.NewReader(b)
	}
	req := httptest.NewRequest(method, path, rd)
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	if adminPassword != "" {
		req.Header.Set("X-Admin-Token", adminPassword)
	}
	if user != "" {
		req.Header.Set("X-User", user)
	}
	rec := httptest.NewRecorder()
	e.server.router.ServeHTTP(rec, req)
	return rec
}

// decode parses the JSON body of a response into v.
func decode(t *testing.T, rec *httptest.ResponseRecorder, v any) {
	t.Helper()
	if err := json.Unmarshal(rec.Body.Bytes(), v); err != nil {
		t.Fatalf("decode %q: %v", rec.Body.String(), err)
	}
}

// wantStatus fails the test if the response has a different status.
func wantStatus(t *testing.T, rec *httptest.ResponseRecorder, want int) {
	t.Helper()
	if rec.Code != want {
		t.Fatalf("status %d, want %d, body: %s", rec.Code, want, rec.Body.String())
	}
}

// createPlan creates a plan through the API and returns its token and admin password.
func (e *testEnv) createPlan() (token, password string) {
	e.t.Helper()
	rec := e.do("POST", "/api/plans", "", map[string]any{
		"title_en":   "Test plan",
		"title_de":   "Testplan",
		"start_date": "2030-06-01",
		"end_date":   "2030-06-03",
		"time_zone":  "Europe/Berlin",
	})
	wantStatus(e.t, rec, http.StatusOK)
	var resp struct{ Token, Password string }
	decode(e.t, rec, &resp)
	return resp.Token, resp.Password
}
