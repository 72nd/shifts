-- Event links of a plan (up to 8, labelled, http/https/mailto/tel), shown in the plan's info sheet
-- and on desktop next to the dates. Existing plans simply have none.
CREATE TABLE plan_links (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    plan_id INTEGER NOT NULL,
    sort_order INTEGER NOT NULL,
    label_de TEXT NOT NULL DEFAULT '',
    label_en TEXT NOT NULL,
    url TEXT NOT NULL,
    FOREIGN KEY (plan_id) REFERENCES shift_plans(id) ON DELETE CASCADE
);
CREATE INDEX idx_plan_links_plan_id ON plan_links(plan_id);
