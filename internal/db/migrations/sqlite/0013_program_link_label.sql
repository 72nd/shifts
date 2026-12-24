-- Button labels of a program item's link ("" = the default "Open link"), like those of shifts.
ALTER TABLE program_items ADD COLUMN link_label_de TEXT NOT NULL DEFAULT '';
ALTER TABLE program_items ADD COLUMN link_label_en TEXT NOT NULL DEFAULT '';
