-- Menstrual cycle tracking (opt-in). Additive.
CREATE TABLE IF NOT EXISTS cycle_settings (
  athlete_id     TEXT PRIMARY KEY REFERENCES athlete_profiles (id) ON DELETE CASCADE,
  tracking       INTEGER NOT NULL DEFAULT 1,
  cycle_length   INTEGER NOT NULL DEFAULT 28,
  period_length  INTEGER NOT NULL DEFAULT 5,
  contraception  TEXT,
  share          INTEGER NOT NULL DEFAULT 1,
  updated_at     TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS cycle_periods (
  id          TEXT PRIMARY KEY,
  athlete_id  TEXT NOT NULL REFERENCES athlete_profiles (id) ON DELETE CASCADE,
  start_date  TEXT NOT NULL,
  end_date    TEXT,
  created_at  TEXT NOT NULL,
  UNIQUE (athlete_id, start_date)
);
CREATE INDEX IF NOT EXISTS cycle_periods_athlete ON cycle_periods (athlete_id, start_date);
