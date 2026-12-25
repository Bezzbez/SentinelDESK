-- Lists can be sorted by title. The same order as for names: é next to e, small letters next to capitals.
ALTER TABLE task ALTER COLUMN title TYPE text COLLATE "und-x-icu";
ALTER TABLE finding ALTER COLUMN title TYPE text COLLATE "und-x-icu";
