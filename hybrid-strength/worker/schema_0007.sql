-- Personal single-use invites, general-link switch, paused (frozen) clients. Additive.
CREATE TABLE IF NOT EXISTS invites (
  code        TEXT PRIMARY KEY,
  coach_id    TEXT NOT NULL REFERENCES profiles (id) ON DELETE CASCADE,
  name        TEXT NOT NULL DEFAULT '',
  created_at  TEXT NOT NULL,
  used_by     TEXT,
  used_at     TEXT
);
CREATE INDEX IF NOT EXISTS invites_coach ON invites (coach_id);
ALTER TABLE coach_settings ADD COLUMN general_link INTEGER NOT NULL DEFAULT 1;
ALTER TABLE athlete_profiles ADD COLUMN frozen_at TEXT;
