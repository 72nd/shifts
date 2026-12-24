-- Program items of a plan (talks, acts, ...). They are linked to shift types; which shifts they belong to
-- follows from the overlap of the times. An item without a type is kept, but shown only to organisers.
CREATE TABLE program_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    plan_id INTEGER NOT NULL,
    start_time TEXT NOT NULL,
    duration INTEGER NOT NULL,
    title_de TEXT NOT NULL DEFAULT '',
    title_en TEXT NOT NULL,
    description_de TEXT NOT NULL DEFAULT '',
    description_en TEXT NOT NULL DEFAULT '',
    link_url TEXT NOT NULL DEFAULT '',
    -- ID of the item in the system it came from ("" = none), so that a later sync finds it again
    external_id TEXT NOT NULL DEFAULT '',
    FOREIGN KEY (plan_id) REFERENCES shift_plans(id) ON DELETE CASCADE
);
CREATE INDEX idx_program_items_plan_id ON program_items(plan_id, start_time);
CREATE UNIQUE INDEX idx_program_items_external_id ON program_items(plan_id, external_id) WHERE external_id <> '';

CREATE TABLE program_item_types (
    item_id INTEGER NOT NULL,
    type_id INTEGER NOT NULL,
    PRIMARY KEY (item_id, type_id),
    FOREIGN KEY (item_id) REFERENCES program_items(id) ON DELETE CASCADE,
    FOREIGN KEY (type_id) REFERENCES shift_types(id) ON DELETE CASCADE
);
CREATE INDEX idx_program_item_types_type_id ON program_item_types(type_id);
