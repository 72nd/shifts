-- Handovers (short overlaps of two shifts of a type drawn one after the other) can be switched off per plan.
ALTER TABLE shift_plans ADD COLUMN show_handovers BOOLEAN NOT NULL DEFAULT true;
