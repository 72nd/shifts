package db

import (
	"io"
	"log/slog"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// countRows returns the number of rows of a query that selects a single count.
func countRows(t *testing.T, d *DB, query string, args ...any) int {
	t.Helper()
	var n int
	if err := d.QueryRow(query, args...).Scan(&n); err != nil {
		t.Fatalf("%s: %v", query, err)
	}
	return n
}

// TestMigrationsApplyAndReopenIsIdempotent migrates an empty database and reopens the same file.
// The second open must not apply anything again and must not create a backup.
func TestMigrationsApplyAndReopenIsIdempotent(t *testing.T) {
	dbPath := filepath.Join(t.TempDir(), "test.db")
	logger := slog.New(slog.NewTextHandler(io.Discard, nil))

	// Number of migration files in the embedded directory (tests run in the package directory)
	entries, err := os.ReadDir("migrations/sqlite")
	if err != nil {
		t.Fatalf("read migrations: %v", err)
	}
	var files int
	for _, e := range entries {
		if strings.HasSuffix(e.Name(), ".sql") {
			files++
		}
	}

	first, err := New(dbPath, logger)
	if err != nil {
		t.Fatalf("first New: %v", err)
	}
	if got := countRows(t, first, "SELECT COUNT(*) FROM schema_migrations"); got != files {
		t.Fatalf("applied migrations = %d, want %d (one per file)", got, files)
	}
	appliedAt := countRows(t, first, "SELECT COUNT(*) FROM schema_migrations WHERE applied_at = ''")
	if appliedAt != 0 {
		t.Fatalf("%d migrations without applied_at", appliedAt)
	}
	if err := first.Close(); err != nil {
		t.Fatalf("close first: %v", err)
	}

	second, err := New(dbPath, logger)
	if err != nil {
		t.Fatalf("second New: %v", err)
	}
	defer second.Close()
	// A fresh database gets no backup at all; the reopen must not add one either
	backupsBefore := listBackups(t, dbPath)
	if len(backupsBefore) != 0 {
		t.Fatalf("fresh database created backups: %v", backupsBefore)
	}

	if got := countRows(t, second, "SELECT COUNT(*) FROM schema_migrations"); got != files {
		t.Fatalf("after reopen: applied migrations = %d, want %d (no duplicates)", got, files)
	}
	if got := countRows(t, second, "SELECT COUNT(DISTINCT version) FROM schema_migrations"); got != files {
		t.Fatalf("after reopen: distinct versions = %d, want %d", got, files)
	}
	if backups := listBackups(t, dbPath); len(backups) != len(backupsBefore) {
		t.Fatalf("reopen with nothing pending created backups: before %v, after %v", backupsBefore, backups)
	}
}

// listBackups returns the pre-migration backups next to the database file.
func listBackups(t *testing.T, dbPath string) []string {
	t.Helper()
	matches, err := filepath.Glob(dbPath + ".*.pre-migration.bak")
	if err != nil {
		t.Fatalf("glob backups: %v", err)
	}
	return matches
}
