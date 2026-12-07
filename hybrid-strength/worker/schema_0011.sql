-- Planned load per set (JSON array of kg or null, one per set). Additive.
ALTER TABLE program_exercises ADD COLUMN set_loads TEXT;
