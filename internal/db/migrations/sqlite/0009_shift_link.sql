-- Optional link per shift (URL plus a German and English button label).
ALTER TABLE shifts ADD COLUMN link_url TEXT NOT NULL DEFAULT '';
ALTER TABLE shifts ADD COLUMN link_label_de TEXT NOT NULL DEFAULT '';
ALTER TABLE shifts ADD COLUMN link_label_en TEXT NOT NULL DEFAULT '';
