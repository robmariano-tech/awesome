-- Coach's own exercises (with uploaded photos) and exercises hidden from the library. Additive.
CREATE TABLE IF NOT EXISTS custom_exercises (
  id          TEXT PRIMARY KEY,
  coach_id    TEXT NOT NULL REFERENCES profiles (id) ON DELETE CASCADE,
  data        TEXT NOT NULL,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS custom_exercises_coach ON custom_exercises (coach_id);
CREATE TABLE IF NOT EXISTS hidden_exercises (
  coach_id     TEXT NOT NULL REFERENCES profiles (id) ON DELETE CASCADE,
  exercise_id  TEXT NOT NULL,
  created_at   TEXT NOT NULL,
  PRIMARY KEY (coach_id, exercise_id)
);
