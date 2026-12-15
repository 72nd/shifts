package db

import (
	"database/sql"
	"fmt"
	"log/slog"

	"github.com/72nd/shifts/internal/util"
)

// migratePersonKeys is the Go step of migration 0007_person_key. It recomputes plan_people.name_key from
// display_name with the current util.PersonKey. If two people of a plan now have the same key (they only
// differed in invisible characters, compatibility forms or case), the one with the lower ID is kept and
// the other row is deleted; both are logged. Participations are not touched, they carry no key.
// It is idempotent: rows whose key is already current stay as they are.
func migratePersonKeys(tx *sql.Tx, logger *slog.Logger) error {
	type person struct {
		id, planID int64
		key, name  string
		newKey     string
	}
	rows, err := tx.Query("SELECT id, plan_id, name_key, display_name FROM plan_people ORDER BY id")
	if err != nil {
		return fmt.Errorf("failed to read plan_people: %w", err)
	}
	var people []person
	for rows.Next() {
		var p person
		if err := rows.Scan(&p.id, &p.planID, &p.key, &p.name); err != nil {
			rows.Close()
			return fmt.Errorf("failed to scan plan_people row: %w", err)
		}
		p.newKey = util.PersonKey(p.name)
		people = append(people, p)
	}
	if err := rows.Err(); err != nil {
		rows.Close()
		return fmt.Errorf("failed to read plan_people: %w", err)
	}
	rows.Close()

	// The first row (lowest ID) of a key wins
	type planKey struct {
		planID int64
		key    string
	}
	owner := map[planKey]int64{}
	var remove []person
	var change []person
	for _, p := range people {
		k := planKey{p.planID, p.newKey}
		if winner, taken := owner[k]; taken {
			logger.Warn("migration: person merged into another with the same key",
				"plan_id", p.planID, "removed_person_id", p.id, "removed_name", p.name, "kept_person_id", winner)
			remove = append(remove, p)
			continue
		}
		owner[k] = p.id
		if p.newKey != p.key {
			change = append(change, p)
		}
	}

	for _, p := range remove {
		if _, err := tx.Exec("DELETE FROM plan_people WHERE id = ?", p.id); err != nil {
			return fmt.Errorf("failed to delete plan_people row %d: %w", p.id, err)
		}
	}
	// Two steps because new keys can equal old keys of other rows (UNIQUE plan_id, name_key)
	for _, p := range change {
		if _, err := tx.Exec("UPDATE plan_people SET name_key = ? WHERE id = ?", fmt.Sprintf("\x00migrating-%d", p.id), p.id); err != nil {
			return fmt.Errorf("failed to update plan_people row %d: %w", p.id, err)
		}
	}
	for _, p := range change {
		if _, err := tx.Exec("UPDATE plan_people SET name_key = ? WHERE id = ?", p.newKey, p.id); err != nil {
			return fmt.Errorf("failed to update plan_people row %d (%q): %w", p.id, p.name, err)
		}
	}
	logger.Info("migration: person keys recomputed", "people", len(people), "changed", len(change), "merged", len(remove))
	return nil
}
