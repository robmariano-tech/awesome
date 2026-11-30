-- Coach's own exercise videos (uploaded file in R2 or YouTube link). Additive.
CREATE TABLE IF NOT EXISTS exercise_videos (
  id           TEXT PRIMARY KEY,
  coach_id     TEXT NOT NULL REFERENCES profiles (id) ON DELETE CASCADE,
  exercise_id  TEXT NOT NULL,
  kind         TEXT NOT NULL CHECK (kind IN ('upload', 'youtube')),
  ref          TEXT NOT NULL,
  title        TEXT NOT NULL DEFAULT '',
  created_at   TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS exercise_videos_coach ON exercise_videos (coach_id, exercise_id);
