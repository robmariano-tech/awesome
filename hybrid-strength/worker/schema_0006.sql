-- Initial questionnaire (anamnesis) answers, one per client. Additive.
CREATE TABLE IF NOT EXISTS intake_forms (
  athlete_id    TEXT PRIMARY KEY REFERENCES athlete_profiles (id) ON DELETE CASCADE,
  answers       TEXT NOT NULL,
  completed_at  TEXT NOT NULL,
  updated_at    TEXT NOT NULL
);
