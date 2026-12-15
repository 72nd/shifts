package web

import (
	"net"
	"net/http"
	"strings"
	"sync"
	"time"
)

// maxBodyBytes caps every request body. The largest legitimate bodies are batch shift
// operations (100 items), coordination drafts and people imports (500 names).
const maxBodyBytes = 4 << 20

// Limits configures the abuse protection of the open endpoints and which interfaces are exposed.
type Limits struct {
	// APIDocsEnabled serves the API reference under /api-docs.
	APIDocsEnabled bool
	// CORSAllowOrigin is sent as Access-Control-Allow-Origin on the API ("*" or one origin). Empty: no CORS
	// headers, browsers then only let pages of the same origin call the API.
	CORSAllowOrigin string

	// ClientIPHeader names the request header that carries the client address when the app runs
	// behind a reverse proxy (e.g. "X-Real-IP" or "X-Forwarded-For"; for a comma separated list the
	// last entry is used, which is the one the proxy added). Empty: use the connection address.
	// Only set it when the app is reachable exclusively through that proxy, otherwise clients can
	// forge their address.
	ClientIPHeader string
	// PlansPerHour limits plan creation per client address; 0 disables the limit.
	PlansPerHour int
	// JoinsPerMinute limits participant sign-ups per client address; 0 disables the limit.
	JoinsPerMinute int
}

// clientIP returns the address of the client, see Limits.ClientIPHeader.
func clientIP(r *http.Request, header string) string {
	if header != "" {
		if v := strings.TrimSpace(r.Header.Get(header)); v != "" {
			if i := strings.LastIndex(v, ","); i >= 0 {
				v = strings.TrimSpace(v[i+1:])
			}
			if len(v) > 64 {
				v = v[:64]
			}
			return v
		}
	}
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		return r.RemoteAddr
	}
	return host
}

func (s *Server) clientIP(r *http.Request) string {
	return clientIP(r, s.limits.ClientIPHeader)
}

// rateLimiter counts events per key in fixed windows. The zero value is ready to use.
type rateLimiter struct {
	mu      sync.Mutex
	entries map[string]*limitEntry
}

type limitEntry struct {
	end   time.Time
	count int
}

// allow records one event for key and reports whether it is within limit per window.
// A limit of 0 or less means unlimited.
func (l *rateLimiter) allow(key string, limit int, window time.Duration) bool {
	if limit <= 0 {
		return true
	}
	now := time.Now()
	l.mu.Lock()
	defer l.mu.Unlock()
	if l.entries == nil {
		l.entries = make(map[string]*limitEntry)
	}
	if len(l.entries) > 10000 {
		for k, e := range l.entries {
			if now.After(e.end) {
				delete(l.entries, k)
			}
		}
	}
	e := l.entries[key]
	if e == nil || now.After(e.end) {
		e = &limitEntry{end: now.Add(window)}
		l.entries[key] = e
	}
	if e.count >= limit {
		return false
	}
	e.count++
	return true
}

// allowPlanCreate answers 429 and returns false when the client created too many plans recently.
func (s *Server) allowPlanCreate(w http.ResponseWriter, r *http.Request) bool {
	if s.createLimiter.allow(s.clientIP(r), s.limits.PlansPerHour, time.Hour) {
		return true
	}
	s.respondTooManyRequests(w)
	return false
}

// allowJoin answers 429 and returns false when the client signed up too often recently.
func (s *Server) allowJoin(w http.ResponseWriter, r *http.Request) bool {
	if s.joinLimiter.allow(s.clientIP(r), s.limits.JoinsPerMinute, time.Minute) {
		return true
	}
	s.respondTooManyRequests(w)
	return false
}

func (s *Server) respondTooManyRequests(w http.ResponseWriter) {
	s.RespondWithError(w, NewAppError(
		ErrTooManyAttempts,
		"Too many requests, try again later",
		http.StatusTooManyRequests,
		nil,
	))
}

// limitBodyMiddleware caps the request body size; reading more fails and the handler answers 400.
func limitBodyMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Body != nil && r.Body != http.NoBody {
			r.Body = http.MaxBytesReader(w, r.Body, maxBodyBytes)
		}
		next.ServeHTTP(w, r)
	})
}

// contentSecurityPolicy is the full policy: everything comes from the app itself, no inline scripts.
// Alpine.js evaluates the expressions in the templates with new Function, so 'unsafe-eval' is needed
// (the CSP build of Alpine would need a rewrite of all templates); inline <script> blocks and event
// handler attributes stay blocked. Styles may be inline (Alpine sets style attributes), images may be
// data: URIs (daisyUI) and blob: (PDF preview). PDFs open from blob: URLs in a new tab, which inherit the policy.
const contentSecurityPolicy = "default-src 'self'; script-src 'self' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; " +
	"img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; object-src 'self' blob:; " +
	"frame-src 'self' blob:; worker-src 'self' blob:; manifest-src 'self'; " +
	"frame-ancestors 'none'; base-uri 'self'; form-action 'self'"

// securityHeadersMiddleware sets headers that do not depend on the page. The plan token is part of
// the URL, so no Referer is sent.
//
// A new script source (an inline script, a CDN, a script injected by a proxy) is blocked by the policy.
// To try a change first, send the policy as Content-Security-Policy-Report-Only: the browser console then
// shows "[Report Only] Refused to ..." instead of blocking.
func securityHeadersMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		h := w.Header()
		h.Set("X-Content-Type-Options", "nosniff")
		h.Set("X-Frame-Options", "DENY")
		h.Set("Referrer-Policy", "no-referrer")
		h.Set("Content-Security-Policy", contentSecurityPolicy)
		next.ServeHTTP(w, r)
	})
}
