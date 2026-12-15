-- Optional plan setting: show the event day number ("Day 3") next to the dates in the plan views.
ALTER TABLE shift_plans ADD COLUMN show_event_day BOOLEAN NOT NULL DEFAULT false;
