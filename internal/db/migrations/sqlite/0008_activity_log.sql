-- Activity log: who (proxy user) did what in a plan. Only written when the app runs behind an
-- auth proxy. shift_id has no foreign key on purpose: entries outlive a deleted shift, the
-- shift is described by the snapshot columns. group_id ties the entries of one coordination run together.
CREATE TABLE activity_log (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    plan_id        INTEGER NOT NULL REFERENCES shift_plans(id) ON DELETE CASCADE,
    created_at     TEXT NOT NULL,
    actor          TEXT NOT NULL DEFAULT '',
    as_admin       BOOLEAN NOT NULL DEFAULT 0,
    action         TEXT NOT NULL,
    shift_id       INTEGER,
    shift_title_de TEXT NOT NULL DEFAULT '',
    shift_title_en TEXT NOT NULL DEFAULT '',
    shift_start    TEXT NOT NULL DEFAULT '',
    name           TEXT NOT NULL DEFAULT '',
    self           BOOLEAN NOT NULL DEFAULT 0,
    group_id       TEXT NOT NULL DEFAULT '',
    count          INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX idx_activity_plan ON activity_log (plan_id, id DESC);
CREATE INDEX idx_activity_shift ON activity_log (plan_id, shift_id, id DESC);
