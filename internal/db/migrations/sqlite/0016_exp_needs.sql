-- Experience needs for several levels: one list of {level, count} instead of a single pair.
-- A shift list overrides the type per level. The columns exp_min_count and exp_min_level
-- are no longer read or written.
ALTER TABLE shift_types ADD COLUMN exp_needs TEXT NOT NULL DEFAULT '[]';
ALTER TABLE shifts ADD COLUMN exp_needs TEXT;

UPDATE shift_types SET exp_needs = json_array(json_object('level', exp_min_level, 'count', exp_min_count))
WHERE exp_min_count > 0 AND exp_min_level <> '';

-- A shift overrode count and level separately: store the resulting pair.
UPDATE shifts SET exp_needs = (
    SELECT json_array(json_object(
        'level', COALESCE(shifts.exp_min_level, t.exp_min_level),
        'count', COALESCE(shifts.exp_min_count, t.exp_min_count)))
    FROM shift_types t
    WHERE t.id = shifts.type_id AND COALESCE(shifts.exp_min_level, t.exp_min_level) <> ''
)
WHERE exp_min_count IS NOT NULL OR exp_min_level IS NOT NULL;

-- A shift with another level than its type also has to switch off the type's level.
UPDATE shifts SET exp_needs = json_insert(exp_needs, '$[#]', json_object(
    'level', (SELECT t.exp_min_level FROM shift_types t WHERE t.id = shifts.type_id), 'count', 0))
WHERE exp_needs IS NOT NULL AND EXISTS (
    SELECT 1 FROM shift_types t
    WHERE t.id = shifts.type_id AND t.exp_min_count > 0 AND t.exp_min_level <> shifts.exp_min_level
);
