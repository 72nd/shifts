-- Admin fields whose values participants may read (not write). Existing fields stay hidden.
ALTER TABLE plan_fields ADD COLUMN visible_to_participants BOOLEAN NOT NULL DEFAULT false;
