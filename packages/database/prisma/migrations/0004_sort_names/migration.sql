-- Sorts names the way people read them: é next to e, and small letters next to capitals.
ALTER TABLE project ALTER COLUMN name TYPE text COLLATE "und-x-icu";
ALTER TABLE team ALTER COLUMN name TYPE text COLLATE "und-x-icu";
ALTER TABLE "user" ALTER COLUMN name TYPE text COLLATE "und-x-icu";
ALTER TABLE organization ALTER COLUMN name TYPE text COLLATE "und-x-icu";
