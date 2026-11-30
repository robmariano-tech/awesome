-- Chest and arm circumferences for the weekly check-in.
alter table public.body_measurements add column if not exists chest_cm numeric(5,1) check (chest_cm between 50 and 250);
alter table public.body_measurements add column if not exists arm_cm numeric(4,1) check (arm_cm between 15 and 80);
