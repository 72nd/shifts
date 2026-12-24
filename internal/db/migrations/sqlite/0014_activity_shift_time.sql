-- Activity log: old and new time of a moved or resized shift (action shift_time). Empty for all
-- other entries. Starts are floating local times like shifts.start_time, durations are minutes.
ALTER TABLE activity_log ADD COLUMN old_start TEXT NOT NULL DEFAULT '';
ALTER TABLE activity_log ADD COLUMN old_duration INTEGER NOT NULL DEFAULT 0;
ALTER TABLE activity_log ADD COLUMN new_start TEXT NOT NULL DEFAULT '';
ALTER TABLE activity_log ADD COLUMN new_duration INTEGER NOT NULL DEFAULT 0;
