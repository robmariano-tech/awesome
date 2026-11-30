-- HYBRID STRENGTH – WOMEN · D1 (SQLite) schema for the self-hosted web version.
-- Access control lives in worker/hsApi.ts (every query is filtered by the
-- signed-in user); this database is never reachable from the browser.
-- Additive only: CREATE ... IF NOT EXISTS.

CREATE TABLE IF NOT EXISTS users (
  id          TEXT PRIMARY KEY,
  email       TEXT NOT NULL UNIQUE,
  pass_hash   TEXT NOT NULL,
  must_change INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS auth_sessions (
  token_hash  TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  expires_at  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS auth_sessions_user ON auth_sessions (user_id);

CREATE TABLE IF NOT EXISTS login_attempts (
  key  TEXT NOT NULL,
  at   TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS login_attempts_key ON login_attempts (key, at);

CREATE TABLE IF NOT EXISTS profiles (
  id           TEXT PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
  role         TEXT NOT NULL DEFAULT 'athlete' CHECK (role IN ('athlete', 'coach')),
  full_name    TEXT NOT NULL DEFAULT '',
  invite_code  TEXT UNIQUE,
  created_at   TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS athlete_profiles (
  id              TEXT PRIMARY KEY REFERENCES profiles (id) ON DELETE CASCADE,
  coach_id        TEXT REFERENCES profiles (id) ON DELETE SET NULL,
  age             INTEGER,
  height_cm       REAL,
  training_level  TEXT,
  injuries        TEXT,
  goal            TEXT,
  goal_type       TEXT,
  created_at      TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS athlete_profiles_coach ON athlete_profiles (coach_id);

CREATE TABLE IF NOT EXISTS programs (
  id          TEXT PRIMARY KEY,
  athlete_id  TEXT NOT NULL REFERENCES athlete_profiles (id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  start_date  TEXT NOT NULL,
  weeks       INTEGER NOT NULL DEFAULT 8,
  active      INTEGER NOT NULL DEFAULT 1,
  created_at  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS programs_athlete ON programs (athlete_id);

CREATE TABLE IF NOT EXISTS program_phases (
  id          TEXT PRIMARY KEY,
  program_id  TEXT NOT NULL REFERENCES programs (id) ON DELETE CASCADE,
  week_from   INTEGER NOT NULL,
  week_to     INTEGER NOT NULL,
  rir_min     INTEGER NOT NULL,
  rir_max     INTEGER NOT NULL,
  label       TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS program_days (
  id          TEXT PRIMARY KEY,
  program_id  TEXT NOT NULL REFERENCES programs (id) ON DELETE CASCADE,
  position    INTEGER NOT NULL,
  code        TEXT NOT NULL,
  name        TEXT NOT NULL,
  focus       TEXT NOT NULL DEFAULT '',
  weekday     INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS program_days_program ON program_days (program_id);

CREATE TABLE IF NOT EXISTS program_exercises (
  id                    TEXT PRIMARY KEY,
  day_id                TEXT NOT NULL REFERENCES program_days (id) ON DELETE CASCADE,
  exercise_id           TEXT NOT NULL,
  position              INTEGER NOT NULL,
  sets                  INTEGER NOT NULL,
  reps_min              INTEGER NOT NULL,
  reps_max              INTEGER NOT NULL,
  per_side              INTEGER NOT NULL DEFAULT 0,
  rest_seconds          INTEGER NOT NULL,
  target_load_kg        REAL,
  coach_notes           TEXT NOT NULL DEFAULT '',
  athlete_change        TEXT,
  original_exercise_id  TEXT,
  updated_at            TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS program_exercises_day ON program_exercises (day_id, position);

CREATE TABLE IF NOT EXISTS workout_sessions (
  id              TEXT PRIMARY KEY,
  athlete_id      TEXT NOT NULL REFERENCES athlete_profiles (id) ON DELETE CASCADE,
  program_id      TEXT NOT NULL REFERENCES programs (id) ON DELETE CASCADE,
  program_day_id  TEXT NOT NULL REFERENCES program_days (id) ON DELETE CASCADE,
  week_number     INTEGER NOT NULL,
  status          TEXT NOT NULL DEFAULT 'in_progress',
  started_at      TEXT NOT NULL,
  completed_at    TEXT,
  athlete_notes   TEXT NOT NULL DEFAULT '',
  updated_at      TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS workout_sessions_athlete ON workout_sessions (athlete_id, started_at);

CREATE TABLE IF NOT EXISTS set_records (
  id                   TEXT PRIMARY KEY,
  session_id           TEXT NOT NULL REFERENCES workout_sessions (id) ON DELETE CASCADE,
  athlete_id           TEXT NOT NULL REFERENCES athlete_profiles (id) ON DELETE CASCADE,
  program_exercise_id  TEXT NOT NULL REFERENCES program_exercises (id) ON DELETE CASCADE,
  exercise_id          TEXT NOT NULL,
  set_number           INTEGER NOT NULL,
  weight_kg            REAL,
  reps                 INTEGER,
  completed            INTEGER NOT NULL DEFAULT 0,
  updated_at           TEXT NOT NULL,
  UNIQUE (session_id, program_exercise_id, set_number)
);
CREATE INDEX IF NOT EXISTS set_records_athlete ON set_records (athlete_id);

CREATE TABLE IF NOT EXISTS exercise_feedback (
  id                   TEXT PRIMARY KEY,
  session_id           TEXT NOT NULL REFERENCES workout_sessions (id) ON DELETE CASCADE,
  athlete_id           TEXT NOT NULL REFERENCES athlete_profiles (id) ON DELETE CASCADE,
  program_exercise_id  TEXT NOT NULL REFERENCES program_exercises (id) ON DELETE CASCADE,
  rir                  INTEGER,
  technique_ok         INTEGER NOT NULL DEFAULT 1,
  updated_at           TEXT NOT NULL,
  UNIQUE (session_id, program_exercise_id)
);
CREATE INDEX IF NOT EXISTS exercise_feedback_athlete ON exercise_feedback (athlete_id);

CREATE TABLE IF NOT EXISTS body_measurements (
  id           TEXT PRIMARY KEY,
  athlete_id   TEXT NOT NULL REFERENCES athlete_profiles (id) ON DELETE CASCADE,
  measured_on  TEXT NOT NULL,
  weight_kg    REAL,
  waist_cm     REAL,
  hip_cm       REAL,
  thigh_cm     REAL,
  photo_path   TEXT,
  notes        TEXT NOT NULL DEFAULT '',
  created_at   TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS body_measurements_athlete ON body_measurements (athlete_id, measured_on);

CREATE TABLE IF NOT EXISTS coach_notes (
  id           TEXT PRIMARY KEY,
  athlete_id   TEXT NOT NULL REFERENCES athlete_profiles (id) ON DELETE CASCADE,
  coach_id     TEXT NOT NULL REFERENCES profiles (id) ON DELETE CASCADE,
  week_number  INTEGER,
  body         TEXT NOT NULL,
  created_at   TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS coach_notes_athlete ON coach_notes (athlete_id);

CREATE TABLE IF NOT EXISTS messages (
  id          TEXT PRIMARY KEY,
  athlete_id  TEXT NOT NULL REFERENCES athlete_profiles (id) ON DELETE CASCADE,
  sender      TEXT NOT NULL CHECK (sender IN ('coach', 'athlete')),
  sender_id   TEXT NOT NULL REFERENCES profiles (id) ON DELETE CASCADE,
  body        TEXT NOT NULL,
  created_at  TEXT NOT NULL,
  read_at     TEXT
);
CREATE INDEX IF NOT EXISTS messages_athlete ON messages (athlete_id, created_at);

CREATE TABLE IF NOT EXISTS announcements (
  id          TEXT PRIMARY KEY,
  coach_id    TEXT NOT NULL REFERENCES profiles (id) ON DELETE CASCADE,
  title       TEXT NOT NULL,
  body        TEXT NOT NULL DEFAULT '',
  pinned      INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS announcements_coach ON announcements (coach_id);

CREATE TABLE IF NOT EXISTS water_logs (
  id          TEXT PRIMARY KEY,
  athlete_id  TEXT NOT NULL REFERENCES athlete_profiles (id) ON DELETE CASCADE,
  day         TEXT NOT NULL,
  ml          INTEGER NOT NULL,
  updated_at  TEXT NOT NULL,
  UNIQUE (athlete_id, day)
);
