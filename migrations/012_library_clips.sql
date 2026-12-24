-- Short clips filmed by AI, their files in the bucket next to the pictures.
ALTER TABLE library_items DROP CONSTRAINT library_items_kind_check;
ALTER TABLE library_items ADD CONSTRAINT library_items_kind_check CHECK (kind IN ('character','place','move','effect','clip'));
