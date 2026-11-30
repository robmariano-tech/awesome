-- Coach settings (default program template for new clients). Additive.
CREATE TABLE IF NOT EXISTS coach_settings (
  coach_id          TEXT PRIMARY KEY REFERENCES profiles (id) ON DELETE CASCADE,
  default_template  TEXT NOT NULL DEFAULT 'glutes'
);
