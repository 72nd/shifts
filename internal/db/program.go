package db

import (
	"database/sql"
	"errors"
	"fmt"

	"github.com/72nd/shifts/internal/model"
	"github.com/mattn/go-sqlite3"
)

const programColumns = `id, start_time, duration, title_de, title_en, description_de, description_en, link_url, link_label_de, link_label_en, link2_url, link2_label_de, link2_label_en, external_id`

// ListProgram returns the program items of a plan ordered by start time.
func (db *DB) ListProgram(planID int64) ([]model.ProgramItem, error) {
	items := []model.ProgramItem{}
	err := db.transaction(func(tx *sql.Tx) error {
		var err error
		items, err = queryProgram(tx, `plan_id = ?`, planID)
		return err
	})
	if err != nil {
		db.logError("ListProgram", err, planID)
		return nil, err
	}
	return items, nil
}

// queryProgram loads the items that match where (a fixed condition of this file) with their type IDs.
func queryProgram(tx *sql.Tx, where string, arg any) ([]model.ProgramItem, error) {
	rows, err := tx.Query(`SELECT `+programColumns+` FROM program_items WHERE `+where+` ORDER BY start_time, id`, arg)
	if err != nil {
		return nil, fmt.Errorf("failed to query program: %w", err)
	}
	defer rows.Close()

	items := []model.ProgramItem{}
	index := map[int64]int{}
	for rows.Next() {
		it := model.ProgramItem{TypeIDs: []int64{}}
		if err := rows.Scan(&it.ID, &it.StartTime, &it.Duration, &it.TitleDE, &it.TitleEN,
			&it.DescriptionDE, &it.DescriptionEN, &it.LinkURL, &it.LinkLabelDE, &it.LinkLabelEN,
			&it.Link2URL, &it.Link2LabelDE, &it.Link2LabelEN, &it.ExternalID); err != nil {
			return nil, fmt.Errorf("failed to scan program item: %w", err)
		}
		if it.DescriptionDE != "" {
			html := renderMarkdown(it.DescriptionDE)
			it.DescriptionDEHTML = &html
		}
		if it.DescriptionEN != "" {
			html := renderMarkdown(it.DescriptionEN)
			it.DescriptionENHTML = &html
		}
		index[it.ID] = len(items)
		items = append(items, it)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("error iterating program: %w", err)
	}

	links, err := tx.Query(`SELECT item_id, type_id FROM program_item_types
		WHERE item_id IN (SELECT id FROM program_items WHERE `+where+`) ORDER BY type_id`, arg)
	if err != nil {
		return nil, fmt.Errorf("failed to query program types: %w", err)
	}
	defer links.Close()
	for links.Next() {
		var itemID, typeID int64
		if err := links.Scan(&itemID, &typeID); err != nil {
			return nil, fmt.Errorf("failed to scan program type: %w", err)
		}
		if i, ok := index[itemID]; ok {
			items[i].TypeIDs = append(items[i].TypeIDs, typeID)
		}
	}
	return items, links.Err()
}

// CreateProgramItems adds the items in one transaction and returns them in the order given.
// ErrNotFound means that a type does not belong to the plan.
func (db *DB) CreateProgramItems(planID int64, reqs []model.ProgramItemRequest) ([]model.ProgramItem, error) {
	created := make([]model.ProgramItem, 0, len(reqs))
	err := db.transaction(func(tx *sql.Tx) error {
		types, err := planTypeIDs(tx, planID)
		if err != nil {
			return err
		}
		for i, req := range reqs {
			res, err := tx.Exec(`INSERT INTO program_items
				(plan_id, start_time, duration, title_de, title_en, description_de, description_en,
				 link_url, link_label_de, link_label_en, link2_url, link2_label_de, link2_label_en, external_id)
				VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE(?, ''))`,
				planID, req.StartTime, req.Duration, req.TitleDE, req.TitleEN,
				req.DescriptionDE, req.DescriptionEN, req.LinkURL,
				req.LinkLabelDE, req.LinkLabelEN,
				req.Link2URL, req.Link2LabelDE, req.Link2LabelEN, req.ExternalID)
			if err != nil {
				return programWriteError(i, "insert", err)
			}
			id, err := res.LastInsertId()
			if err != nil {
				return fmt.Errorf("failed to get insert ID: %w", err)
			}
			if err := setProgramTypes(tx, id, req.TypeIDs, types); err != nil {
				return fmt.Errorf("items[%d]: %w", i, err)
			}
			item, err := queryProgram(tx, `id = ?`, id)
			if err != nil {
				return err
			}
			created = append(created, item...)
		}
		return nil
	})
	if err != nil {
		db.logError("CreateProgramItems", err, planID, len(reqs))
		return nil, err
	}
	return created, nil
}

// UpdateProgramItems changes the set fields of the items, all or nothing. ErrNotFound means that an
// item or a type does not belong to the plan.
func (db *DB) UpdateProgramItems(planID int64, patches []model.ProgramItemPatch) ([]model.ProgramItem, error) {
	updated := make([]model.ProgramItem, 0, len(patches))
	err := db.transaction(func(tx *sql.Tx) error {
		types, err := planTypeIDs(tx, planID)
		if err != nil {
			return err
		}
		for i, p := range patches {
			// A nil pointer is NULL, so COALESCE keeps the stored value.
			res, err := tx.Exec(`UPDATE program_items SET
				start_time = COALESCE(?, start_time), duration = COALESCE(?, duration),
				title_de = COALESCE(?, title_de), title_en = COALESCE(?, title_en),
				description_de = COALESCE(?, description_de), description_en = COALESCE(?, description_en),
				link_url = COALESCE(?, link_url), link_label_de = COALESCE(?, link_label_de),
				link_label_en = COALESCE(?, link_label_en), link2_url = COALESCE(?, link2_url),
				link2_label_de = COALESCE(?, link2_label_de), link2_label_en = COALESCE(?, link2_label_en),
				external_id = COALESCE(?, external_id)
				WHERE id = ? AND plan_id = ?`,
				nullableDateTime(p.StartTime), p.Duration, p.TitleDE, p.TitleEN,
				p.DescriptionDE, p.DescriptionEN, p.LinkURL,
				p.LinkLabelDE, p.LinkLabelEN,
				p.Link2URL, p.Link2LabelDE, p.Link2LabelEN, p.ExternalID, p.ID, planID)
			if err != nil {
				return programWriteError(i, "update", err)
			}
			if n, err := res.RowsAffected(); err != nil {
				return fmt.Errorf("failed to get rows affected: %w", err)
			} else if n == 0 {
				return fmt.Errorf("items[%d]: %w: program item %d", i, ErrNotFound, p.ID)
			}
			if p.TypeIDs != nil {
				if _, err := tx.Exec(`DELETE FROM program_item_types WHERE item_id = ?`, p.ID); err != nil {
					return fmt.Errorf("failed to remove program types: %w", err)
				}
				if err := setProgramTypes(tx, p.ID, p.TypeIDs, types); err != nil {
					return fmt.Errorf("items[%d]: %w", i, err)
				}
			}
			item, err := queryProgram(tx, `id = ?`, p.ID)
			if err != nil {
				return err
			}
			updated = append(updated, item...)
		}
		return nil
	})
	if err != nil {
		db.logError("UpdateProgramItems", err, planID, len(patches))
		return nil, err
	}
	return updated, nil
}

// DeleteProgramItems removes the items, all or nothing.
func (db *DB) DeleteProgramItems(planID int64, ids []int64) error {
	err := db.transaction(func(tx *sql.Tx) error {
		for _, id := range ids {
			res, err := tx.Exec(`DELETE FROM program_items WHERE id = ? AND plan_id = ?`, id, planID)
			if err != nil {
				return fmt.Errorf("failed to delete program item: %w", err)
			}
			if n, err := res.RowsAffected(); err != nil {
				return fmt.Errorf("failed to get rows affected: %w", err)
			} else if n == 0 {
				return fmt.Errorf("%w: program item %d", ErrNotFound, id)
			}
		}
		return nil
	})
	if err != nil {
		db.logError("DeleteProgramItems", err, planID, ids)
	}
	return err
}

// programWriteError names the duplicate external ID, the only unique value of an item.
func programWriteError(i int, action string, err error) error {
	var se sqlite3.Error
	if errors.As(err, &se) && se.ExtendedCode == sqlite3.ErrConstraintUnique {
		return fmt.Errorf("items[%d]: %w", i, ErrExternalIDExists)
	}
	return fmt.Errorf("failed to %s program item: %w", action, err)
}

func planTypeIDs(tx *sql.Tx, planID int64) (map[int64]bool, error) {
	rows, err := tx.Query(`SELECT id FROM shift_types WHERE plan_id = ?`, planID)
	if err != nil {
		return nil, fmt.Errorf("failed to query shift types: %w", err)
	}
	defer rows.Close()
	ids := map[int64]bool{}
	for rows.Next() {
		var id int64
		if err := rows.Scan(&id); err != nil {
			return nil, fmt.Errorf("failed to scan shift type: %w", err)
		}
		ids[id] = true
	}
	return ids, rows.Err()
}

func setProgramTypes(tx *sql.Tx, itemID int64, typeIDs []int64, valid map[int64]bool) error {
	for _, typeID := range typeIDs {
		if !valid[typeID] {
			return fmt.Errorf("%w: shift type %d", ErrNotFound, typeID)
		}
		if _, err := tx.Exec(`INSERT INTO program_item_types (item_id, type_id) VALUES (?, ?)`, itemID, typeID); err != nil {
			return fmt.Errorf("failed to link shift type: %w", err)
		}
	}
	return nil
}
