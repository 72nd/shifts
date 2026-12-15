package web

import (
	"errors"
	"log/slog"
	"net/http"
	"strings"
	"time"

	"github.com/72nd/shifts/internal/db"
	"github.com/gorilla/mux"
)

// middlewareManager handles all middleware functionality
type middlewareManager struct {
	logger *slog.Logger
	db     *db.DB
}

// newMiddlewareManager creates a new middleware manager
func newMiddlewareManager(logger *slog.Logger, db *db.DB) *middlewareManager {
	return &middlewareManager{
		logger: logger,
		db:     db,
	}
}

// corsMiddleware handles CORS headers for cross-origin requests (e.g., from Swagger UI)
func (m *middlewareManager) corsMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		// Set CORS headers
		w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type, X-Admin-Token, Authorization")
		w.Header().Set("Access-Control-Expose-Headers", "Content-Type")

		// Handle preflight OPTIONS requests
		if r.Method == "OPTIONS" {
			w.WriteHeader(http.StatusOK)
			return
		}

		next.ServeHTTP(w, r)
	})
}

// loggingMiddleware logs all requests with their path, method and duration
func (m *middlewareManager) loggingMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
		next.ServeHTTP(w, r)
		args := []any{
			"method", r.Method,
			"path", r.URL.Path,
			"duration", time.Since(start).String(),
		}
		if strings.HasPrefix(r.URL.Path, "/static/") {
			m.logger.Debug("request completed", args...)
		} else {
			m.logger.Info("request completed", args...)
		}
	})
}

// adminMiddleware verifies that the request has a valid admin token
func (m *middlewareManager) adminMiddleware(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		// Track authentication duration
		start := time.Now()
		
		vars := mux.Vars(r)
		token := vars["token"]
		adminToken := r.Header.Get("X-Admin-Token")

		// Get plan to verify admin password
		plan, err := m.db.GetShiftPlanByToken(token)
		if err != nil {
			m.logger.Error("failed to get shift plan", "error", err)
			http.Error(w, "Failed to get shift plan", http.StatusInternalServerError)
			return
		}

		if plan == nil {
			http.NotFound(w, r)
			return
		}

		// Verify admin token
		valid, err := m.db.ValidateShiftPlanPassword(plan.ID, adminToken)
		if err != nil {
			if errors.Is(err, db.ErrTooManyAttempts) {
				adminAuthAttemptsTotal.WithLabelValues("blocked").Inc()
				http.Error(w, "Too many failed attempts, try again in a minute", http.StatusTooManyRequests)
				return
			}
			m.logger.Error("failed to verify admin token", "error", err)
			http.Error(w, "Failed to verify admin token", http.StatusInternalServerError)
			return
		}
		if !valid {
			// Track failed authentication
			duration := time.Since(start).Seconds()
			adminAuthDuration.Observe(duration)
			adminAuthAttemptsTotal.WithLabelValues("failure").Inc()
			
			http.Error(w, "Unauthorized", http.StatusUnauthorized)
			return
		}

		// Track successful authentication
		duration := time.Since(start).Seconds()
		adminAuthDuration.Observe(duration)
		adminAuthAttemptsTotal.WithLabelValues("success").Inc()

		next(w, r)
	}
}
