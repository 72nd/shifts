package web

import (
	"bytes"
	"context"
	"embed"
	"encoding/json"
	"fmt"
	"io/fs"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"

	"github.com/72nd/shifts/internal/db"
	"github.com/72nd/shifts/internal/export"
	"github.com/gorilla/mux"
	"github.com/prometheus/client_golang/prometheus/promhttp"
)

// "static" without "/*": hidden entries (.DS_Store, tool folders) are left out
//
//go:embed templates/* static docs/*.md docs/images/*
var content embed.FS

// Server represents the HTTP server
type Server struct {
	db            *db.DB
	logger        *slog.Logger
	templates     *templateManager
	docs          *documentationManager
	middleware    *middlewareManager
	router        *mux.Router
	exportService *export.Service
	typesCache    typesCache
	etags         map[string]string // of the embedded files, see fileETags
	defaultView   string            // "list", "chrono", "timetable" or "timeline" — fallback for shift plan page view mode
	defaultZone   string            // IANA name of the default time zone for new plans

	hub             *realtimeHub
	realtimeEnabled bool

	auth          AuthProxyConfig
	limits        Limits
	createLimiter rateLimiter // plan creation per client address
	joinLimiter   rateLimiter // participant sign-ups per client address
}

// NewServer creates a new server instance. defaultView must be "list", "chrono", "timetable" or "timeline".
func NewServer(db *db.DB, logger *slog.Logger, defaultView, defaultZone string, realtimeEnabled bool, auth AuthProxyConfig, limits Limits) (*Server, error) {
	// Create export service
	exportService := export.NewService(db)

	// Register exporters
	exportService.RegisterExporter(export.NewJSONExporter())
	exportService.RegisterExporter(export.NewVacanciesExporter())
	exportService.RegisterExporter(export.NewCSVExporter())

	s := &Server{
		db:            db,
		logger:        logger,
		templates:     newTemplateManager(logger, auth),
		auth:          auth,
		docs:          newDocumentationManager(logger),
		middleware:    newMiddlewareManager(logger, db),
		router:        mux.NewRouter(),
		exportService: exportService,
		defaultView:   defaultView,
		defaultZone:   defaultZone,

		hub:             newRealtimeHub(),
		realtimeEnabled: realtimeEnabled,
		limits:          limits,
	}
	s.middleware.clientIP = s.clientIP
	s.middleware.corsAllowOrigin = limits.CORSAllowOrigin

	// Parse templates
	if err := s.templates.parseTemplates(); err != nil {
		return nil, fmt.Errorf("failed to parse templates: %w", err)
	}

	// Parse documentation
	if err := s.docs.parseDocumentation(); err != nil {
		return nil, fmt.Errorf("failed to parse documentation: %w", err)
	}

	etags, err := fileETags(content)
	if err != nil {
		return nil, fmt.Errorf("failed to hash embedded files: %w", err)
	}
	s.etags = etags

	// Setup routes
	s.setupRoutes()

	return s, nil
}

// setupRoutes configures all routes for the application
func (s *Server) setupRoutes() {
	// Static files - use embedded filesystem
	staticFS, err := fs.Sub(content, "static")
	if err != nil {
		s.logger.Error("failed to setup static file server", "error", err)
	} else {
		files := http.FileServer(http.FS(staticFS))
		s.router.PathPrefix("/static/").Handler(gzipMiddleware(http.StripPrefix("/static/",
			http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				s.setFileCacheHeaders(w, "static/"+r.URL.Path)
				files.ServeHTTP(w, r)
			}))))
	}

	// HTML routes
	s.router.HandleFunc("/", s.handleIndex).Methods("GET")
	s.router.HandleFunc("/plans/new", s.handleNewShiftPlan).Methods("GET")
	s.router.HandleFunc("/plans/success", s.handleShiftPlanSuccess).Methods("GET")
	s.router.HandleFunc("/plans/{token}", s.handleViewShiftPlan).Methods("GET")
	s.router.HandleFunc("/plans/{token}/stats", s.handleShiftPlanStats).Methods("GET")
	s.router.HandleFunc("/plans/{token}/coordinate", s.handleCoordinationPage).Methods("GET")
	s.router.HandleFunc("/plans/{token}/activity", s.handleActivityPage).Methods("GET")
	s.router.HandleFunc("/help", s.handleHelp).Methods("GET")
	if s.limits.APIDocsEnabled {
		s.router.HandleFunc("/api-docs", s.handleAPIDocs).Methods("GET")
	}
	s.router.HandleFunc("/images/{filename}", s.handleHelpImage).Methods("GET")
	s.router.HandleFunc("/plan-deleted", s.handlePlanDeleted()).Methods("GET")

	// API routes
	api := s.router.PathPrefix("/api").Subrouter()
	// CORS only on API routes and only when configured (browser based external API clients)
	if s.limits.CORSAllowOrigin != "" {
		api.Use(s.middleware.corsMiddleware)
	}
	// gzip runs inside the logging/metrics middleware (added on the root router); skips /events
	api.Use(gzipMiddleware)
	// Handle OPTIONS preflight requests for all API routes (catch-all)
	api.PathPrefix("/").Methods("OPTIONS").HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		// CORS headers are already set by the middleware
		w.WriteHeader(http.StatusOK)
	})

	// Plan routes
	api.HandleFunc("/plans", s.handleCreateShiftPlan).Methods("POST")
	api.HandleFunc("/plans/{token}", s.handleGetShiftPlan).Methods("GET")
	api.HandleFunc("/plans/{token}", s.middleware.adminMiddleware(s.handleUpdateShiftPlan)).Methods("PUT")
	api.HandleFunc("/plans/{token}", s.middleware.adminMiddleware(s.handleDeleteShiftPlan)).Methods("DELETE")
	api.HandleFunc("/plans/{token}/verify-admin", s.handleVerifyAdmin).Methods("POST")
	api.HandleFunc("/plans/{token}/stats", s.handleGetShiftPlanStats).Methods("GET")
	api.HandleFunc("/plans/{token}/export", s.middleware.adminMiddleware(s.handleExportPlan)).Methods("GET")
	api.HandleFunc("/plans/{token}/activity", s.middleware.adminMiddleware(s.handleGetActivity)).Methods("GET")

	api.HandleFunc("/plans/{token}/events", s.handlePlanEvents).Methods("GET")

	// Type routes
	api.HandleFunc("/plans/{token}/types", s.handleGetShiftTypes).Methods("GET")
	api.HandleFunc("/plans/{token}/types", s.middleware.adminMiddleware(s.handleCreateShiftType)).Methods("POST")
	api.HandleFunc("/plans/{token}/types/order", s.middleware.adminMiddleware(s.handleUpdateShiftTypeOrder)).Methods("PUT")
	api.HandleFunc("/plans/{token}/types/{typeId}", s.middleware.adminMiddleware(s.handleUpdateShiftType)).Methods("PUT")
	api.HandleFunc("/plans/{token}/types/{typeId}", s.middleware.adminMiddleware(s.handleDeleteShiftType)).Methods("DELETE")

	// Program items; "batch" before {itemId}
	api.HandleFunc("/plans/{token}/program", s.handleGetProgram).Methods("GET")
	api.HandleFunc("/plans/{token}/program", s.middleware.adminMiddleware(s.handleCreateProgramItem)).Methods("POST")
	api.HandleFunc("/plans/{token}/program/batch", s.middleware.adminMiddleware(s.handleBatchCreateProgram)).Methods("POST")
	api.HandleFunc("/plans/{token}/program/batch", s.middleware.adminMiddleware(s.handleBatchUpdateProgram)).Methods("PUT")
	api.HandleFunc("/plans/{token}/program/batch", s.middleware.adminMiddleware(s.handleBatchDeleteProgram)).Methods("DELETE")
	api.HandleFunc("/plans/{token}/program/{itemId}", s.middleware.adminMiddleware(s.handleUpdateProgramItem)).Methods("PUT")
	api.HandleFunc("/plans/{token}/program/{itemId}", s.middleware.adminMiddleware(s.handleDeleteProgramItem)).Methods("DELETE")

	// Shift routes
	api.HandleFunc("/plans/{token}/shifts", s.middleware.adminMiddleware(s.handleCreateShift)).Methods("POST")

	// Batch shift operations (must be before {shiftId} routes to avoid routing conflicts)
	api.HandleFunc("/plans/{token}/participants/batch", s.middleware.adminMiddleware(s.handleBatchAddParticipants)).Methods("POST")
	api.HandleFunc("/plans/{token}/shifts/batch", s.middleware.adminMiddleware(s.handleBatchCreateShifts)).Methods("POST")
	api.HandleFunc("/plans/{token}/shifts/batch", s.middleware.adminMiddleware(s.handleBatchUpdateShifts)).Methods("PUT")
	api.HandleFunc("/plans/{token}/shifts/batch", s.middleware.adminMiddleware(s.handleBatchDeleteShifts)).Methods("DELETE")

	// Single shift operations
	api.HandleFunc("/plans/{token}/shifts/{shiftId}", s.middleware.adminMiddleware(s.handleUpdateShift)).Methods("PUT")
	api.HandleFunc("/plans/{token}/shifts/{shiftId}", s.middleware.adminMiddleware(s.handleDeleteShift)).Methods("DELETE")
	api.HandleFunc("/plans/{token}/shifts/{shiftId}/lock", s.middleware.adminMiddleware(s.handleLockShift)).Methods("POST")
	api.HandleFunc("/plans/{token}/shifts/{shiftId}/unlock", s.middleware.adminMiddleware(s.handleUnlockShift)).Methods("POST")

	// Participant routes
	api.HandleFunc("/plans/{token}/shifts/{shiftId}/participants", s.handleAddParticipant).Methods("POST")
	api.HandleFunc("/plans/{token}/shifts/{shiftId}/participants/{participantId}", s.handleRemoveParticipant).Methods("DELETE")

	// Person field routes ("order" before {fieldId})
	api.HandleFunc("/plans/{token}/fields", s.middleware.adminMiddleware(s.handleCreateField)).Methods("POST")
	api.HandleFunc("/plans/{token}/fields/order", s.middleware.adminMiddleware(s.handleUpdateFieldOrder)).Methods("PUT")
	api.HandleFunc("/plans/{token}/fields/{fieldId}", s.middleware.adminMiddleware(s.handleUpdateField)).Methods("PUT")
	api.HandleFunc("/plans/{token}/fields/{fieldId}", s.middleware.adminMiddleware(s.handleDeleteField)).Methods("DELETE")

	// People routes (fixed paths before {key})
	api.HandleFunc("/plans/{token}/people", s.middleware.adminMiddleware(s.handleListPeople)).Methods("GET")
	api.HandleFunc("/plans/{token}/people", s.middleware.adminMiddleware(s.handleUpsertPerson)).Methods("PUT")
	api.HandleFunc("/plans/{token}/people/import", s.middleware.adminMiddleware(s.handleImportPeople)).Methods("POST")
	api.HandleFunc("/plans/{token}/people/delete", s.middleware.adminMiddleware(s.handleDeletePeople)).Methods("POST")
	api.HandleFunc("/plans/{token}/people/rename", s.middleware.adminMiddleware(s.handleRenamePerson)).Methods("POST")
	api.HandleFunc("/plans/{token}/personal", s.handlePersonalPlan).Methods("GET")
	api.HandleFunc("/plans/{token}/people/lookup", s.handleLookupPerson).Methods("GET")
	api.HandleFunc("/plans/{token}/people/{key:.+}", s.middleware.adminMiddleware(s.handleDeletePerson)).Methods("DELETE")

	// Coordination
	api.HandleFunc("/plans/{token}/coordination/apply", s.middleware.adminMiddleware(s.handleApplyCoordination)).Methods("POST")
	api.HandleFunc("/plans/{token}/coordination/drafts", s.middleware.adminMiddleware(s.handleListDrafts)).Methods("GET")
	api.HandleFunc("/plans/{token}/coordination/drafts", s.middleware.adminMiddleware(s.handleCreateDraft)).Methods("POST")
	api.HandleFunc("/plans/{token}/coordination/drafts/{id}", s.middleware.adminMiddleware(s.handleGetDraft)).Methods("GET")
	api.HandleFunc("/plans/{token}/coordination/drafts/{id}", s.middleware.adminMiddleware(s.handleUpdateDraft)).Methods("PUT")
	api.HandleFunc("/plans/{token}/coordination/drafts/{id}", s.middleware.adminMiddleware(s.handleDeleteDraft)).Methods("DELETE")

	// Panic recovery runs first so it also covers the other middleware
	s.router.Use(s.middleware.recoverMiddleware)

	// Add logging middleware to all routes
	s.router.Use(s.middleware.loggingMiddleware)

	// Security headers and request body cap on all routes
	s.router.Use(securityHeadersMiddleware)
	s.router.Use(limitBodyMiddleware)

	// Add metrics middleware to all routes
	s.router.Use(s.middleware.metricsMiddleware)

	// 404 Handler for HTML routes (must be added last)
	s.router.NotFoundHandler = s.handle404()
}

// Start starts the HTTP server
func (s *Server) Start(host string, port int) error {
	// Create server with timeouts
	// WriteTimeout of 120s leaves room for large exports and long-running API calls
	srv := &http.Server{
		Handler:           s.router,
		Addr:              fmt.Sprintf("%s:%d", host, port),
		WriteTimeout:      120 * time.Second,
		ReadTimeout:       15 * time.Second,
		ReadHeaderTimeout: 5 * time.Second,
		IdleTimeout:       60 * time.Second,
		MaxHeaderBytes:    32 << 10,
	}

	// Start server
	s.logger.Info("starting server", "addr", srv.Addr)

	// Shut down gracefully on SIGINT/SIGTERM (docker stop) so running requests and DB transactions finish.
	// Open SSE streams never finish on their own, so end them first; otherwise Shutdown waits for the timeout.
	srv.RegisterOnShutdown(s.hub.Close)
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	errCh := make(chan error, 1)
	go func() { errCh <- srv.ListenAndServe() }()
	go s.runActivityPurge(ctx)

	select {
	case err := <-errCh:
		return err
	case <-ctx.Done():
		s.logger.Info("shutting down")
		shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		if err := srv.Shutdown(shutdownCtx); err != nil {
			// A request outlasted the timeout; close the connections hard
			s.logger.Warn("graceful shutdown incomplete", "error", err)
			return srv.Close()
		}
		return nil
	}
}

// StartMetricsServer starts a separate HTTP server for Prometheus metrics
// This server runs on a different port and only exposes /metrics endpoint
func (s *Server) StartMetricsServer(host string, port int) error {
	metricsRouter := http.NewServeMux()
	metricsRouter.Handle("/metrics", promhttp.Handler())

	metricsServer := &http.Server{
		Addr:         fmt.Sprintf("%s:%d", host, port),
		Handler:      metricsRouter,
		ReadTimeout:  5 * time.Second,
		WriteTimeout: 10 * time.Second,
		IdleTimeout:  15 * time.Second,
	}

	s.logger.Info("starting metrics server", "addr", metricsServer.Addr)
	return metricsServer.ListenAndServe()
}

// handleVerifyAdmin verifies the admin password for a shift plan
func (s *Server) handleVerifyAdmin(w http.ResponseWriter, r *http.Request) {
	vars := mux.Vars(r)
	token := vars["token"]

	var data struct {
		Password string `json:"password"`
	}

	if err := decodeJSONBody(r.Body, &data); err != nil {
		s.RespondWithError(w, NewAppError(
			ErrInvalidInput,
			"Invalid request body",
			http.StatusBadRequest,
			err,
		))
		return
	}

	plan, err := s.db.GetShiftPlanByToken(token)
	if err != nil {
		s.RespondWithError(w, NewAppError(
			ErrDatabaseError,
			"Failed to get shift plan",
			http.StatusInternalServerError,
			err,
		))
		return
	}

	if plan == nil {
		s.RespondWithError(w, NewAppError(
			ErrResourceNotFound,
			"Shift plan not found",
			http.StatusNotFound,
			nil,
		))
		return
	}

	valid, err := s.db.ValidateShiftPlanPassword(plan.ID, data.Password, s.clientIP(r))
	if err != nil {
		s.RespondWithError(w, passwordCheckError(err))
		return
	}
	if !valid {
		s.RespondWithError(w, NewAppError(
			ErrInvalidPassword,
			"Invalid password",
			http.StatusUnauthorized,
			nil,
		))
		return
	}

	// Return the password as token
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]string{
		"token": data.Password,
	})
}

// RespondWithError sendet eine Fehlerantwort an den Client und loggt den Fehler
func (s *Server) RespondWithError(w http.ResponseWriter, err *AppError) {
	RespondWithError(w, s.logger, err)
}

func (s *Server) handleHelp(w http.ResponseWriter, r *http.Request) {
	// Both languages are delivered; the page shows the one selected in the navbar menu.
	de, okDe := s.docs.getDocumentation("de")
	en, okEn := s.docs.getDocumentation("en")
	if !okDe || !okEn {
		s.logger.Error("documentation not found")
		http.Error(w, "Documentation not found", http.StatusInternalServerError)
		return
	}

	data := map[string]interface{}{
		"De": helpDoc{Lang: "de", DocumentContent: de},
		"En": helpDoc{Lang: "en", DocumentContent: en},
	}

	s.templates.render(w, r, "help.html", data)
}

// handleAPIDocs shows the API reference (English only).
func (s *Server) handleAPIDocs(w http.ResponseWriter, r *http.Request) {
	doc, ok := s.docs.getDocumentation("api")
	if !ok {
		s.logger.Error("API documentation not found")
		http.Error(w, "Documentation not found", http.StatusInternalServerError)
		return
	}
	s.templates.render(w, r, "api-docs.html", doc)
}

func (s *Server) handleHelpImage(w http.ResponseWriter, r *http.Request) {
	vars := mux.Vars(r)
	filename := vars["filename"]

	// Construct the path to the image in the embedded filesystem
	imagePath := fmt.Sprintf("docs/images/%s", filename)

	// Read the image from the embedded filesystem
	data, err := content.ReadFile(imagePath)
	if err != nil {
		s.logger.Error("failed to read help image", "error", err, "path", imagePath)
		http.NotFound(w, r)
		return
	}

	s.setFileCacheHeaders(w, imagePath)
	// ServeContent takes the content type from the extension and answers If-None-Match
	http.ServeContent(w, r, filename, time.Time{}, bytes.NewReader(data))
}

func (s *Server) handlePlanDeleted() http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		s.templates.render(w, r, "plan-deleted.html", nil)
	}
}

func (s *Server) handle404() http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		// Only handle non-API routes
		if !strings.HasPrefix(r.URL.Path, "/api/") {
			data := map[string]interface{}{
				"error": fmt.Sprintf("Die URL '%s' wurde nicht gefunden.", r.URL.Path),
			}
			w.Header().Set("Content-Type", "text/html; charset=utf-8")
			w.WriteHeader(http.StatusNotFound)
			s.templates.render(w, r, "404.html", data)
			return
		}

		// For API routes, return JSON error
		s.RespondWithError(w, NewAppError(
			ErrResourceNotFound,
			"Resource not found",
			http.StatusNotFound,
			nil,
		))
	})
}
