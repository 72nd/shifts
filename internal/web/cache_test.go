package web

import (
	"net/http"
	"net/http/httptest"
	"testing"
)

// Embedded files have no modification time, so without an ETag the browser loads them again on every visit.
func TestEmbeddedFilesRevalidateByETag(t *testing.T) {
	env := newTestEnv(t)
	get := func(path, ifNoneMatch string) *httptest.ResponseRecorder {
		r := httptest.NewRequest("GET", path, nil)
		r.Header.Set("Accept-Encoding", "gzip")
		if ifNoneMatch != "" {
			r.Header.Set("If-None-Match", ifNoneMatch)
		}
		w := httptest.NewRecorder()
		env.server.router.ServeHTTP(w, r)
		return w
	}

	etags := map[string]bool{}
	for _, path := range []string{"/static/js/app.js", "/static/css/app.css", "/images/export-poster-de.png"} {
		first := get(path, "")
		etag := first.Header().Get("ETag")
		if first.Code != http.StatusOK || etag == "" {
			t.Fatalf("%s: status %d, ETag %q", path, first.Code, etag)
		}
		etags[etag] = true
		if got := first.Header().Get("Cache-Control"); got != "no-cache" {
			t.Errorf("%s: Cache-Control = %q, want no-cache (a release must be picked up at once)", path, got)
		}

		second := get(path, etag)
		if second.Code != http.StatusNotModified || second.Body.Len() != 0 {
			t.Errorf("%s: revalidation gave status %d with %d bytes, want an empty 304", path, second.Code, second.Body.Len())
		}
		if stale := get(path, `W/"other"`); stale.Code != http.StatusOK || stale.Body.Len() == 0 {
			t.Errorf("%s: outdated ETag gave status %d with %d bytes, want the file", path, stale.Code, stale.Body.Len())
		}
	}
	if len(etags) != 3 {
		t.Errorf("different files must have different ETags, got %v", etags)
	}

	if w := get("/static/js/missing.js", ""); w.Code != http.StatusNotFound || w.Header().Get("ETag") != "" {
		t.Errorf("missing file: status %d, ETag %q", w.Code, w.Header().Get("ETag"))
	}
}
