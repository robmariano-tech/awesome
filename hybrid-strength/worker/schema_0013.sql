-- Exercises taken out of a plan after they were logged are hidden, not deleted, so
-- the logged sets stay in the history (set_records cascade on delete). Additive.
ALTER TABLE program_exercises ADD COLUMN removed_at TEXT;
