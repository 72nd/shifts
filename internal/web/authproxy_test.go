package web

import (
	"net/http/httptest"
	"testing"
)

func TestAuthProxyDevUser(t *testing.T) {
	cfg := AuthProxyConfig{Enabled: true, UserHeader: "X-User", DevUser: "dev@example.org"}

	r := httptest.NewRequest("GET", "/", nil)
	if got := cfg.user(r); got != "dev" {
		t.Errorf("without header: got %q, want %q", got, "dev")
	}

	r.Header.Set("X-User", "anna")
	if got := cfg.user(r); got != "anna" {
		t.Errorf("real header must win: got %q, want %q", got, "anna")
	}

	cfg.Enabled = false
	if got := cfg.user(r); got != "" {
		t.Errorf("disabled proxy: got %q, want empty", got)
	}
}

func TestAuthProxyPageDataUser(t *testing.T) {
	cfg := AuthProxyConfig{Enabled: true, UserHeader: "X-User"}
	r := httptest.NewRequest("GET", "/", nil)
	r.Header.Set("X-User", "  anna.lange@example.org ")
	d := cfg.pageData(r)
	if d.User != "anna.lange@example.org" || d.Nickname != "anna.lange" {
		t.Errorf("got user %q, nickname %q", d.User, d.Nickname)
	}
}
