-- Who ticked a workout as done without logging it in the app ('athlete' | 'coach'). Additive.
ALTER TABLE workout_sessions ADD COLUMN marked_by TEXT;
