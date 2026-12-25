-- A second optional link per program item, with the same rules as the first one.
ALTER TABLE program_items ADD COLUMN link2_url TEXT NOT NULL DEFAULT '';
ALTER TABLE program_items ADD COLUMN link2_label_de TEXT NOT NULL DEFAULT '';
ALTER TABLE program_items ADD COLUMN link2_label_en TEXT NOT NULL DEFAULT '';
