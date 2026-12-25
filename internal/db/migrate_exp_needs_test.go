package db

import (
	"path/filepath"
	"testing"
)

// TestMigrationExpNeeds converts the single count/level pair of types and shifts into the list.
// A shift list overrides the type per level, so a changed level also has to switch off the type's one.
func TestMigrationExpNeeds(t *testing.T) {
	dbPath := filepath.Join(t.TempDir(), "test.db")
	createAtVersion(t, dbPath, 15)
	execRaw(t, dbPath,
		`INSERT INTO shift_plans (id, token, admin_password, title_en, title_de, start_date, end_date, created_at) VALUES (1, 't', 'h', 'P', 'P', '2030-06-01', '2030-06-02', '2030-01-01T00:00:00Z')`,
		`INSERT INTO shift_types (id, plan_id, sort_order, title_en, title_de, exp_min_count, exp_min_level) VALUES
			(1, 1, 0, 'A', 'A', 2, 'mid'), (2, 1, 1, 'B', 'B', 0, NULL)`,
		`INSERT INTO shifts (id, type_id, start_time, duration, required, exp_min_count, exp_min_level) VALUES
			(1, 1, '2030-06-01T10:00:00', 60, 3, NULL, NULL),
			(2, 1, '2030-06-01T10:00:00', 60, 3, 1, NULL),
			(3, 1, '2030-06-01T10:00:00', 60, 3, NULL, 'high'),
			(4, 1, '2030-06-01T10:00:00', 60, 3, 0, NULL),
			(5, 2, '2030-06-01T10:00:00', 60, 3, 1, 'high')`,
	)
	d := openMigrated(t, dbPath)

	for query, want := range map[string]string{
		`SELECT exp_needs FROM shift_types WHERE id = 1`:           `[{"level":"mid","count":2}]`,
		`SELECT exp_needs FROM shift_types WHERE id = 2`:           `[]`,
		`SELECT COALESCE(exp_needs, '-') FROM shifts WHERE id = 1`: `-`,
		`SELECT exp_needs FROM shifts WHERE id = 2`:                `[{"level":"mid","count":1}]`,
		`SELECT exp_needs FROM shifts WHERE id = 3`:                `[{"level":"high","count":2},{"level":"mid","count":0}]`,
		`SELECT exp_needs FROM shifts WHERE id = 4`:                `[{"level":"mid","count":0}]`,
		`SELECT exp_needs FROM shifts WHERE id = 5`:                `[{"level":"high","count":1}]`,
	} {
		var got string
		if err := d.QueryRow(query).Scan(&got); err != nil {
			t.Errorf("%s: %v", query, err)
		} else if got != want {
			t.Errorf("%s = %s, want %s", query, got, want)
		}
	}
}
