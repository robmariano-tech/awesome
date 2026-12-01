-- Session perceived intensity (asked when the workout is finished).
alter table public.workout_sessions add column if not exists intensity text check (intensity in ('hard', 'moderate', 'easy'));
