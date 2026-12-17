package db

import (
	"database/sql"
	"io"
	"log/slog"
	"path/filepath"
	"reflect"
	"slices"
	"strings"
	"testing"
	"time"

	// Zone data for the expected conversions, independent of the system's zoneinfo
	_ "time/tzdata"

	"github.com/72nd/shifts/internal/model"
)

// Versions of the migrations that carry Go steps (see goSteps in migrate.go)
const (
	localTimesVersion = 2
	personKeyVersion  = 7
)

var migrateTestLogger = slog.New(slog.NewTextHandler(io.Discard, nil))

// useBerlin makes Europe/Berlin the default zone for the test. The migration assigns this zone to
// every existing plan.
func useBerlin(t *testing.T) {
	t.Helper()
	berlin, err := time.LoadLocation("Europe/Berlin")
	if err != nil {
		t.Fatalf("load Europe/Berlin: %v", err)
	}
	prev := model.DefaultLocation()
	model.SetDefaultLocation(berlin)
	t.Cleanup(func() { model.SetDefaultLocation(prev) })
}

// openRawSQL opens the database file without the migration runner.
func openRawSQL(t *testing.T, dbPath string) *sql.DB {
	t.Helper()
	sqlDB, err := sql.Open("sqlite3", "file:"+dbPath+"?_foreign_keys=1&_journal_mode=WAL")
	if err != nil {
		t.Fatalf("open %s: %v", dbPath, err)
	}
	sqlDB.SetMaxOpenConns(1)
	return sqlDB
}

// execRaw runs statements on the database file without the migration runner.
func execRaw(t *testing.T, dbPath string, stmts ...string) {
	t.Helper()
	sqlDB := openRawSQL(t, dbPath)
	defer sqlDB.Close()
	for _, s := range stmts {
		if _, err := sqlDB.Exec(s); err != nil {
			t.Fatalf("%s: %v", s, err)
		}
	}
}

// createAtVersion writes a database in the state after migration version upTo. The production
// migration code runs for versions 1..upTo, so db.New afterwards applies only the rest. The
// bookkeeping table is created as migrate() creates it.
func createAtVersion(t *testing.T, dbPath string, upTo int) {
	t.Helper()
	sqlDB := openRawSQL(t, dbPath)
	defer sqlDB.Close()
	if _, err := sqlDB.Exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
		version INTEGER PRIMARY KEY,
		name TEXT NOT NULL,
		applied_at TEXT NOT NULL)`); err != nil {
		t.Fatalf("create schema_migrations: %v", err)
	}
	migrations, err := loadMigrations()
	if err != nil {
		t.Fatalf("loadMigrations: %v", err)
	}
	d := &DB{DB: sqlDB, logger: migrateTestLogger}
	for _, m := range migrations {
		if m.version > upTo {
			break
		}
		if err := d.applyMigration(m); err != nil {
			t.Fatalf("apply migration %04d: %v", m.version, err)
		}
	}
}

// createLegacy writes a database as v0.5.x left it: the initial schema without schema_migrations.
// The is_locked column of shifts is left out, so the baseline step has to add it.
func createLegacy(t *testing.T, dbPath string) {
	t.Helper()
	body, err := migrationFiles.ReadFile(migrationDir + "/0001_init.sql")
	if err != nil {
		t.Fatalf("read 0001_init.sql: %v", err)
	}
	const lockedColumn = "    is_locked BOOLEAN NOT NULL DEFAULT false,\n"
	schema := string(body)
	if !strings.Contains(schema, lockedColumn) {
		t.Fatalf("0001_init.sql changed, adjust the legacy fixture")
	}
	schema = strings.Replace(schema, lockedColumn, "", 1)

	sqlDB := openRawSQL(t, dbPath)
	defer sqlDB.Close()
	if _, err := sqlDB.Exec(schema); err != nil {
		t.Fatalf("create legacy schema: %v", err)
	}
}

// openMigrated opens the database with db.New (which runs the pending migrations) and closes it when the test ends.
func openMigrated(t *testing.T, dbPath string) *DB {
	t.Helper()
	d, err := New(dbPath, migrateTestLogger)
	if err != nil {
		t.Fatalf("New: %v", err)
	}
	t.Cleanup(func() { d.Close() })
	return d
}

// versionsIn returns the versions recorded in schema_migrations, ascending.
func versionsIn(t *testing.T, q *sql.DB) []int {
	t.Helper()
	rows, err := q.Query("SELECT version FROM schema_migrations ORDER BY version")
	if err != nil {
		t.Fatalf("read schema_migrations: %v", err)
	}
	defer rows.Close()
	var out []int
	for rows.Next() {
		var v int
		if err := rows.Scan(&v); err != nil {
			t.Fatalf("scan: %v", err)
		}
		out = append(out, v)
	}
	if err := rows.Err(); err != nil {
		t.Fatalf("rows: %v", err)
	}
	return out
}

// readTimes returns every stored time value of the fixture keyed by table and ID. Plans
// are shown as "start end created_at day_boundary time_zone".
func readTimes(t *testing.T, q *sql.DB) map[string]string {
	t.Helper()
	rows, err := q.Query(`
		SELECT 'shift ' || id, start_time FROM shifts
		UNION ALL
		SELECT 'participant ' || id, created_at FROM participants
		UNION ALL
		SELECT 'plan ' || id, start_date || ' ' || end_date || ' ' || created_at || ' ' || day_boundary_time || ' ' || time_zone
		FROM shift_plans`)
	if err != nil {
		t.Fatalf("read times: %v", err)
	}
	defer rows.Close()
	out := map[string]string{}
	for rows.Next() {
		var k, v string
		if err := rows.Scan(&k, &v); err != nil {
			t.Fatalf("scan times: %v", err)
		}
		out[k] = v
	}
	if err := rows.Err(); err != nil {
		t.Fatalf("rows: %v", err)
	}
	return out
}

// legacyFixture is v0.5.x data: RFC3339 instants, plan dates as instants, and a plan without day boundary.
// It needs the schema of version 1 only.
var legacyFixture = []string{
	`INSERT INTO shift_plans (id, token, admin_password, start_date, end_date, created_at, title_en, day_boundary_time)
	 VALUES (1, 'tok-one', 'x', '2026-03-28T23:00:00Z', '2026-04-02T22:00:00Z', '2026-03-28T23:00:00+01:00', 'Plan one', '04:00'),
	        (2, 'tok-two', 'x', '2026-07-01', '2026-07-02', '2026-07-01T10:00:00+02:00', 'Plan two', '')`,
	`INSERT INTO shift_types (id, plan_id, sort_order, title_de, title_en)
	 VALUES (1, 1, 0, 'Schicht', 'Shift'), (2, 2, 0, 'Schicht', 'Shift')`,
	// Plan 1 around the DST switches on 2026-03-29 (01:00 UTC) and 2026-10-25 (01:00 UTC)
	`INSERT INTO shifts (id, type_id, start_time, duration, required) VALUES
		(1, 1, '2026-03-29T00:30:00Z', 60, 1),
		(2, 1, '2026-03-29T01:30:00Z', 60, 1),
		(3, 1, '2026-10-25T00:30:00Z', 60, 1),
		(4, 1, '2026-10-25T12:00:00Z', 60, 1),
		(5, 1, '2026-07-01T07:00:00Z', 60, 1),
		(6, 1, '2026-07-01T11:00:00+04:00', 60, 1),
		(7, 1, '2026-07-01T07:00:00.25Z', 60, 1),
		(8, 1, '2026-04-01T10:00:00', 60, 1),
		(9, 2, '2026-07-01T07:00:00Z', 60, 1)`,
	`INSERT INTO participants (id, shift_id, name, created_at) VALUES
		(1, 1, 'Anna', '2026-07-01T10:00:00+02:00'),
		(2, 1, 'Ben', '2026-07-01T08:00:00Z')`,
}

// withStatements returns the fixture plus extra statements.
func withStatements(extra ...string) []string {
	return append(append([]string{}, legacyFixture...), extra...)
}

// TestMigrationLegacyDatabaseIsBaselined opens a database without schema_migrations, as v0.5.x wrote it.
// It must get a backup, the missing column, the version record of 0001 and all later migrations.
func TestMigrationLegacyDatabaseIsBaselined(t *testing.T) {
	useBerlin(t)
	dbPath := filepath.Join(t.TempDir(), "legacy.db")
	createLegacy(t, dbPath)
	execRaw(t, dbPath, legacyFixture...)

	d, err := New(dbPath, migrateTestLogger)
	if err != nil {
		t.Fatalf("New on legacy database: %v", err)
	}
	defer d.Close()

	// The version 1 file has CREATE TABLE statements; running it on the existing tables would fail,
	// so a successful open also shows that the baseline did not run it.
	migrations, err := loadMigrations()
	if err != nil {
		t.Fatalf("loadMigrations: %v", err)
	}
	var want []int
	for _, m := range migrations {
		want = append(want, m.version)
	}
	if got := versionsIn(t, d.DB); !reflect.DeepEqual(got, want) {
		t.Fatalf("schema_migrations = %v, want %v", got, want)
	}
	if n := countRows(t, d, "SELECT COUNT(*) FROM pragma_table_info('shifts') WHERE name = 'is_locked'"); n != 1 {
		t.Fatalf("is_locked column missing after baseline (count %d)", n)
	}
	if n := countRows(t, d, "SELECT COUNT(*) FROM pragma_table_info('shift_plans') WHERE name = 'time_zone'"); n != 1 {
		t.Fatalf("time_zone column missing after migration 0002 (count %d)", n)
	}
	if got := len(listBackups(t, dbPath)); got != 1 {
		t.Fatalf("backups = %d, want 1", got)
	}
	if got := readTimes(t, d.DB)["shift 1"]; got != "2026-03-29T01:30:00" {
		t.Fatalf("shift 1 after upgrade = %q, want 2026-03-29T01:30:00", got)
	}
}

// TestMigrationLocalTimesConvertsLegacyValues migrates version 1 data with RFC3339 values to floating
// local times in the plan zone (Europe/Berlin), including the DST switch days.
func TestMigrationLocalTimesConvertsLegacyValues(t *testing.T) {
	useBerlin(t)
	dbPath := filepath.Join(t.TempDir(), "test.db")
	createAtVersion(t, dbPath, 1)
	execRaw(t, dbPath, legacyFixture...)

	d := openMigrated(t, dbPath)
	got := readTimes(t, d.DB)

	want := map[string]string{
		// Spring switch 2026-03-29 at 01:00 UTC: 00:30Z is still CET, 01:30Z is already CEST
		"shift 1": "2026-03-29T01:30:00",
		"shift 2": "2026-03-29T03:30:00",
		// Autumn switch 2026-10-25 at 01:00 UTC: 00:30Z is still CEST, 12:00Z is CET
		"shift 3": "2026-10-25T02:30:00",
		"shift 4": "2026-10-25T13:00:00",
		// Offsets are converted to the plan zone, fractional seconds are dropped
		"shift 5": "2026-07-01T09:00:00",
		"shift 6": "2026-07-01T09:00:00",
		"shift 7": "2026-07-01T09:00:00",
		// Floating values are already in the new format and stay unchanged
		"shift 8": "2026-04-01T10:00:00",
		"shift 9": "2026-07-01T09:00:00",

		// Plan dates: the date of the instant plus 12 hours (local midnight 29 March, 2 April 22:00Z = 3 April)
		// created_at becomes UTC RFC3339; an empty day boundary becomes 00:00
		"plan 1": "2026-03-29 2026-04-03 2026-03-28T22:00:00Z 04:00 Europe/Berlin",
		"plan 2": "2026-07-01 2026-07-02 2026-07-01T08:00:00Z 00:00 Europe/Berlin",

		"participant 1": "2026-07-01T08:00:00Z",
		"participant 2": "2026-07-01T08:00:00Z",
	}
	if !reflect.DeepEqual(got, want) {
		for k, w := range want {
			if got[k] != w {
				t.Errorf("%s = %q, want %q", k, got[k], w)
			}
		}
		for k := range got {
			if _, ok := want[k]; !ok {
				t.Errorf("unexpected value %s = %q", k, got[k])
			}
		}
	}
}

// TestMigrationLocalTimesStepIsIdempotent runs the Go step of 0002 twice on the same data. The second
// run must not fail (time_zone exists already) and must not change anything.
func TestMigrationLocalTimesStepIsIdempotent(t *testing.T) {
	useBerlin(t)
	dbPath := filepath.Join(t.TempDir(), "test.db")
	createAtVersion(t, dbPath, 1)
	execRaw(t, dbPath, legacyFixture...)

	sqlDB := openRawSQL(t, dbPath)
	defer sqlDB.Close()
	d := &DB{DB: sqlDB, logger: migrateTestLogger}
	runStep := func() {
		t.Helper()
		if err := d.transaction(func(tx *sql.Tx) error {
			return migrateLocalTimes(tx, migrateTestLogger)
		}); err != nil {
			t.Fatalf("migrateLocalTimes: %v", err)
		}
	}

	runStep()
	first := readTimes(t, sqlDB)
	runStep()
	second := readTimes(t, sqlDB)
	if !reflect.DeepEqual(first, second) {
		t.Fatalf("second run changed values:\nfirst:  %v\nsecond: %v", first, second)
	}
}

// TestMigrationReopenAfterConversionChangesNothing reopens a converted database. Nothing may change, and no
// second backup may be written.
func TestMigrationReopenAfterConversionChangesNothing(t *testing.T) {
	useBerlin(t)
	dbPath := filepath.Join(t.TempDir(), "test.db")
	createAtVersion(t, dbPath, 1)
	execRaw(t, dbPath, legacyFixture...)

	first, err := New(dbPath, migrateTestLogger)
	if err != nil {
		t.Fatalf("first New: %v", err)
	}
	before := readTimes(t, first.DB)
	if err := first.Close(); err != nil {
		t.Fatalf("close: %v", err)
	}
	backupsBefore := listBackups(t, dbPath)

	second, err := New(dbPath, migrateTestLogger)
	if err != nil {
		t.Fatalf("second New: %v", err)
	}
	defer second.Close()
	if after := readTimes(t, second.DB); !reflect.DeepEqual(before, after) {
		t.Fatalf("reopen changed values:\nbefore: %v\nafter:  %v", before, after)
	}
	if backups := listBackups(t, dbPath); len(backups) != len(backupsBefore) {
		t.Fatalf("reopen with nothing pending created backups: before %v, after %v", backupsBefore, backups)
	}
}

// TestMigrationBackupHoldsPreMigrationState checks that the backup is written before the first pending
// migration and holds the old data and schema.
func TestMigrationBackupHoldsPreMigrationState(t *testing.T) {
	useBerlin(t)
	dbPath := filepath.Join(t.TempDir(), "test.db")
	createAtVersion(t, dbPath, 1)
	execRaw(t, dbPath, legacyFixture...)

	openMigrated(t, dbPath)

	backups := listBackups(t, dbPath)
	if len(backups) != 1 {
		t.Fatalf("backups = %v, want exactly one", backups)
	}
	backup, err := sql.Open("sqlite3", "file:"+backups[0]+"?mode=ro")
	if err != nil {
		t.Fatalf("open backup: %v", err)
	}
	defer backup.Close()

	if got := versionsIn(t, backup); !reflect.DeepEqual(got, []int{1}) {
		t.Fatalf("backup schema_migrations = %v, want [1]", got)
	}
	// readTimes2 only reads shifts: time_zone does not exist before migration 0002
	if got := readTimes2(t, backup)["shift 1"]; got != "2026-03-29T00:30:00Z" {
		t.Fatalf("backup shift 1 = %q, want the legacy value", got)
	}
	var n int
	if err := backup.QueryRow("SELECT COUNT(*) FROM pragma_table_info('shift_plans') WHERE name = 'time_zone'").Scan(&n); err != nil {
		t.Fatalf("pragma: %v", err)
	}
	if n != 0 {
		t.Fatalf("backup already has time_zone column")
	}
}

// TestMigrationLocalTimesRejectsUnreadableData checks that unreadable legacy values fail the migration
// instead of being skipped. The failed migration must roll back completely.
func TestMigrationLocalTimesRejectsUnreadableData(t *testing.T) {
	useBerlin(t)
	cases := []struct {
		name string
		stmt string
		want string
	}{
		{"shift start", `UPDATE shifts SET start_time = 'next tuesday' WHERE id = 1`, "invalid start_time"},
		{"plan start date", `UPDATE shift_plans SET start_date = '01.07.2026' WHERE id = 2`, "invalid start_date"},
		{"plan created_at", `UPDATE shift_plans SET created_at = 'yesterday' WHERE id = 1`, "invalid created_at"},
		{"participant created_at", `UPDATE participants SET created_at = '2026-07-01 10:00' WHERE id = 1`, "invalid created_at"},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			dbPath := filepath.Join(t.TempDir(), "test.db")
			createAtVersion(t, dbPath, 1)
			execRaw(t, dbPath, withStatements(tc.stmt)...)

			d, err := New(dbPath, migrateTestLogger)
			if err == nil {
				d.Close()
				t.Fatalf("New succeeded with unreadable %s", tc.name)
			}
			if !strings.Contains(err.Error(), tc.want) || !strings.Contains(err.Error(), "0002_local_times") {
				t.Fatalf("error = %v, want %q in migration 0002_local_times", err, tc.want)
			}

			// Nothing of the failed migration may remain: version 1 only, no time_zone column, legacy values
			sqlDB := openRawSQL(t, dbPath)
			defer sqlDB.Close()
			if got := versionsIn(t, sqlDB); !reflect.DeepEqual(got, []int{1}) {
				t.Fatalf("schema_migrations after failure = %v, want [1]", got)
			}
			var n int
			if err := sqlDB.QueryRow("SELECT COUNT(*) FROM pragma_table_info('shift_plans') WHERE name = 'time_zone'").Scan(&n); err != nil {
				t.Fatalf("pragma: %v", err)
			}
			if n != 0 {
				t.Fatalf("time_zone column left behind by failed migration")
			}
			if got := readTimes2(t, sqlDB); got["shift 2"] != "2026-03-29T01:30:00Z" {
				t.Fatalf("shift 2 after failure = %q, want untouched legacy value", got["shift 2"])
			}
		})
	}
}

// readTimes2 reads the shift start times only, for databases without the time_zone column.
func readTimes2(t *testing.T, q *sql.DB) map[string]string {
	t.Helper()
	rows, err := q.Query("SELECT 'shift ' || id, start_time FROM shifts")
	if err != nil {
		t.Fatalf("read shifts: %v", err)
	}
	defer rows.Close()
	out := map[string]string{}
	for rows.Next() {
		var k, v string
		if err := rows.Scan(&k, &v); err != nil {
			t.Fatalf("scan: %v", err)
		}
		out[k] = v
	}
	return out
}

// TestMigrationPersonKeysRecomputedAndDuplicatesMerged runs migration 0007 on participants that
// differ only in Unicode forms, case, spacing or invisible characters.
func TestMigrationPersonKeysRecomputedAndDuplicatesMerged(t *testing.T) {
	dbPath := filepath.Join(t.TempDir(), "test.db")
	createAtVersion(t, dbPath, personKeyVersion-1)

	const now = "2026-07-01T10:00:00Z"
	execRaw(t, dbPath,
		`INSERT INTO shift_plans (id, token, admin_password, start_date, end_date, created_at, title_en)
		 VALUES (1, 'tok-one', 'x', '2026-07-01', '2026-07-02', '2026-06-01T00:00:00Z', 'Plan one'),
		        (2, 'tok-two', 'x', '2026-07-01', '2026-07-02', '2026-06-01T00:00:00Z', 'Plan two')`,
		`INSERT INTO plan_people (id, plan_id, name_key, display_name, created_at, updated_at) VALUES
			(1,  1, 'stale-1', 'Anna', '`+now+`', '`+now+`'),
			(2,  1, 'stale-2', 'Jörg', '`+now+`', '`+now+`'),
			(3,  1, 'stale-3', 'Jörg', '`+now+`', '`+now+`'),
			(4,  1, 'stale-4', 'A​nna', '`+now+`', '`+now+`'),
			(5,  1, 'stale-5', 'Straße', '`+now+`', '`+now+`'),
			(6,  1, 'stale-6', 'STRASSE', '`+now+`', '`+now+`'),
			(7,  1, 'stale-7', '  Max   Mustermann ', '`+now+`', '`+now+`'),
			(8,  1, 'stale-8', 'Max Mustermann', '`+now+`', '`+now+`'),
			(9,  1, 'zoë', 'Zoë', '`+now+`', '`+now+`'),
			(10, 2, 'alice', 'Bob', '`+now+`', '`+now+`'),
			(11, 2, 'bob', 'Alice', '`+now+`', '`+now+`'),
			(12, 2, 'stale-12', 'Anna', '`+now+`', '`+now+`')`,
	)

	d := openMigrated(t, dbPath)

	// Lower ID wins. Rows 3, 4, 6 and 8 duplicate an earlier row and are deleted. Plan 2 is a
	// separate namespace: its "Anna" (12) stays. Rows 10 and 11 swap their keys.
	want := map[int]string{
		1:  "anna",
		2:  "jörg",
		5:  "strasse",
		7:  "max mustermann",
		9:  "zoë",
		10: "bob",
		11: "alice",
		12: "anna",
	}
	got := map[int]string{}
	rows, err := d.Query("SELECT id, name_key FROM plan_people ORDER BY id")
	if err != nil {
		t.Fatalf("read plan_people: %v", err)
	}
	for rows.Next() {
		var id int
		var key string
		if err := rows.Scan(&id, &key); err != nil {
			rows.Close()
			t.Fatalf("scan: %v", err)
		}
		got[id] = key
	}
	rows.Close()
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("plan_people after migration = %v, want %v", got, want)
	}

	if got := versionsIn(t, d.DB); !slices.Contains(got, personKeyVersion) {
		t.Fatalf("applied versions = %v, want %d among them", got, personKeyVersion)
	}
	if n := len(listBackups(t, dbPath)); n != 1 {
		t.Fatalf("backups = %d, want 1", n)
	}
}
