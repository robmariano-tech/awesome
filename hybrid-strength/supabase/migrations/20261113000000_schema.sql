-- =====================================================================
-- HYBRID STRENGTH – WOMEN · schema, Row Level Security, functions
-- =====================================================================
-- Security model
--   * Every new auth user gets a `profiles` row with role = 'athlete'.
--     Roles can NOT be chosen or changed by the client. A coach is
--     promoted with SQL (see README: `select public.promote_to_coach(...)`).
--   * An athlete only sees her own data.
--   * A coach only sees athletes whose athlete_profiles.coach_id = coach.
--   * The anon role has no access to any table.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------

create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  role        text not null default 'athlete' check (role in ('athlete', 'coach')),
  full_name   text not null default '',
  created_at  timestamptz not null default now()
);

create table public.athlete_profiles (
  id                 uuid primary key references public.profiles (id) on delete cascade,
  coach_id           uuid references public.profiles (id) on delete set null,
  age                int  check (age between 10 and 100),
  height_cm          numeric(5,1) check (height_cm between 100 and 230),
  training_level     text,
  injuries           text,
  goal               text,
  created_at         timestamptz not null default now()
);

-- Global exercise library (Portuguese content)
create table public.exercises (
  id               uuid primary key default gen_random_uuid(),
  slug             text unique not null,
  name_pt          text not null,
  name_en          text not null,
  description      text not null default '',
  technique        text[] not null default '{}',
  muscles_primary  text[] not null default '{}',
  muscles_secondary text[] not null default '{}',
  common_mistakes  text[] not null default '{}',
  images           text[] not null default '{}',
  image_is_illustration boolean not null default false,
  equipment        text not null default '',
  -- 'weight' = kg × reps, 'bodyweight' = reps only, 'time' = seconds
  tracking         text not null default 'weight' check (tracking in ('weight', 'bodyweight', 'time')),
  load_increment_kg numeric(4,1) not null default 2.5,
  created_at       timestamptz not null default now()
);

create table public.programs (
  id          uuid primary key default gen_random_uuid(),
  athlete_id  uuid not null references public.athlete_profiles (id) on delete cascade,
  name        text not null,
  start_date  date not null,
  weeks       int  not null default 8 check (weeks between 1 and 52),
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);
create unique index programs_one_active_per_athlete on public.programs (athlete_id) where active;

-- RIR target per week of the block
create table public.program_phases (
  id          uuid primary key default gen_random_uuid(),
  program_id  uuid not null references public.programs (id) on delete cascade,
  week_from   int not null,
  week_to     int not null,
  rir_min     int not null,
  rir_max     int not null,
  label       text not null default '',
  check (week_from <= week_to and rir_min <= rir_max)
);

create table public.program_days (
  id          uuid primary key default gen_random_uuid(),
  program_id  uuid not null references public.programs (id) on delete cascade,
  position    int  not null,
  code        text not null,
  name        text not null,
  focus       text not null default '',
  weekday     int  not null check (weekday between 0 and 6), -- 0 = domingo, 1 = segunda ...
  unique (program_id, position)
);

create table public.program_exercises (
  id              uuid primary key default gen_random_uuid(),
  day_id          uuid not null references public.program_days (id) on delete cascade,
  exercise_id     uuid not null references public.exercises (id),
  position        int  not null,
  sets            int  not null check (sets between 1 and 10),
  reps_min        int  not null check (reps_min > 0),
  reps_max        int  not null check (reps_max >= reps_min),
  per_side        boolean not null default false,
  rest_seconds    int  not null check (rest_seconds between 0 and 600),
  target_load_kg  numeric(6,2) check (target_load_kg >= 0),
  coach_notes     text not null default '',
  updated_at      timestamptz not null default now()
);
create index on public.program_exercises (day_id, position);

create table public.workout_sessions (
  id              uuid primary key default gen_random_uuid(),
  athlete_id      uuid not null references public.athlete_profiles (id) on delete cascade,
  program_id      uuid not null references public.programs (id) on delete cascade,
  program_day_id  uuid not null references public.program_days (id) on delete cascade,
  week_number     int  not null check (week_number between 1 and 52),
  status          text not null default 'in_progress' check (status in ('in_progress', 'completed')),
  started_at      timestamptz not null default now(),
  completed_at    timestamptz,
  athlete_notes   text not null default '',
  updated_at      timestamptz not null default now()
);
create index on public.workout_sessions (athlete_id, started_at desc);

create table public.set_records (
  id                   uuid primary key default gen_random_uuid(),
  session_id           uuid not null references public.workout_sessions (id) on delete cascade,
  athlete_id           uuid not null references public.athlete_profiles (id) on delete cascade,
  program_exercise_id  uuid not null references public.program_exercises (id) on delete cascade,
  exercise_id          uuid not null references public.exercises (id),
  set_number           int  not null check (set_number between 1 and 10),
  weight_kg            numeric(6,2) check (weight_kg >= 0 and weight_kg <= 500),
  reps                 int  check (reps >= 0 and reps <= 600),
  completed            boolean not null default false,
  updated_at           timestamptz not null default now(),
  unique (session_id, program_exercise_id, set_number)
);
create index on public.set_records (athlete_id, exercise_id);

-- Per-exercise feedback in a session (RIR on the last set + technique)
create table public.exercise_feedback (
  id                   uuid primary key default gen_random_uuid(),
  session_id           uuid not null references public.workout_sessions (id) on delete cascade,
  athlete_id           uuid not null references public.athlete_profiles (id) on delete cascade,
  program_exercise_id  uuid not null references public.program_exercises (id) on delete cascade,
  rir                  int check (rir between 0 and 5),
  technique_ok         boolean not null default true,
  updated_at           timestamptz not null default now(),
  unique (session_id, program_exercise_id)
);

create table public.body_measurements (
  id           uuid primary key default gen_random_uuid(),
  athlete_id   uuid not null references public.athlete_profiles (id) on delete cascade,
  measured_on  date not null default current_date,
  weight_kg    numeric(5,2) check (weight_kg between 25 and 300),
  waist_cm     numeric(5,1) check (waist_cm between 30 and 250),
  hip_cm       numeric(5,1) check (hip_cm between 30 and 250),
  thigh_cm     numeric(5,1) check (thigh_cm between 20 and 150),
  photo_path   text,
  notes        text not null default '',
  created_at   timestamptz not null default now()
);
create index on public.body_measurements (athlete_id, measured_on desc);

create table public.coach_notes (
  id           uuid primary key default gen_random_uuid(),
  athlete_id   uuid not null references public.athlete_profiles (id) on delete cascade,
  coach_id     uuid not null references public.profiles (id) on delete cascade,
  week_number  int,
  body         text not null check (length(body) between 1 and 5000),
  created_at   timestamptz not null default now()
);
create index on public.coach_notes (athlete_id, created_at desc);

-- ---------------------------------------------------------------------
-- Helper functions (SECURITY DEFINER so they can be used inside RLS
-- policies without recursion). They only ever answer about auth.uid().
-- ---------------------------------------------------------------------

create or replace function public.is_coach()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'coach');
$$;

create or replace function public.can_view_athlete(p_athlete uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select p_athlete = auth.uid()
      or exists (select 1 from public.athlete_profiles a
                 where a.id = p_athlete and a.coach_id = auth.uid());
$$;

create or replace function public.is_coach_of(p_athlete uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.athlete_profiles a
                 where a.id = p_athlete and a.coach_id = auth.uid());
$$;

create or replace function public.program_athlete(p_program uuid)
returns uuid language sql stable security definer set search_path = public as $$
  select athlete_id from public.programs where id = p_program;
$$;

create or replace function public.day_athlete(p_day uuid)
returns uuid language sql stable security definer set search_path = public as $$
  select p.athlete_id from public.program_days d join public.programs p on p.id = d.program_id
  where d.id = p_day;
$$;

create or replace function public.session_athlete(p_session uuid)
returns uuid language sql stable security definer set search_path = public as $$
  select athlete_id from public.workout_sessions where id = p_session;
$$;

create or replace function public.program_exercise_athlete(p_pe uuid)
returns uuid language sql stable security definer set search_path = public as $$
  select p.athlete_id from public.program_exercises pe
  join public.program_days d on d.id = pe.day_id
  join public.programs p on p.id = d.program_id
  where pe.id = p_pe;
$$;

-- ---------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------

alter table public.profiles           enable row level security;
alter table public.athlete_profiles   enable row level security;
alter table public.exercises          enable row level security;
alter table public.programs           enable row level security;
alter table public.program_phases     enable row level security;
alter table public.program_days       enable row level security;
alter table public.program_exercises  enable row level security;
alter table public.workout_sessions   enable row level security;
alter table public.set_records        enable row level security;
alter table public.exercise_feedback  enable row level security;
alter table public.body_measurements  enable row level security;
alter table public.coach_notes        enable row level security;

-- No anonymous access at all
revoke all on all tables in schema public from anon;

-- profiles: see yourself, your athletes, or your coach. Only the name is editable.
create policy profiles_select on public.profiles for select to authenticated
  using (
    id = auth.uid()
    or public.is_coach_of(id)
    or exists (select 1 from public.athlete_profiles a where a.id = auth.uid() and a.coach_id = profiles.id)
  );
create policy profiles_update_self on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());
revoke insert, update, delete on public.profiles from authenticated;
grant update (full_name) on public.profiles to authenticated;

-- athlete_profiles
create policy athlete_profiles_select on public.athlete_profiles for select to authenticated
  using (public.can_view_athlete(id));
create policy athlete_profiles_update on public.athlete_profiles for update to authenticated
  using (public.can_view_athlete(id)) with check (public.can_view_athlete(id));
revoke insert, delete, update on public.athlete_profiles from authenticated;
grant update (age, height_cm, training_level, injuries, goal) on public.athlete_profiles to authenticated;

-- exercises: library readable by every signed-in user, editable by coaches
create policy exercises_select on public.exercises for select to authenticated using (true);
create policy exercises_insert on public.exercises for insert to authenticated with check (public.is_coach());
create policy exercises_update on public.exercises for update to authenticated using (public.is_coach()) with check (public.is_coach());

-- programs & structure: athlete reads, coach reads/writes
create policy programs_select on public.programs for select to authenticated
  using (public.can_view_athlete(athlete_id));
create policy programs_write on public.programs for all to authenticated
  using (public.is_coach_of(athlete_id)) with check (public.is_coach_of(athlete_id));

create policy phases_select on public.program_phases for select to authenticated
  using (public.can_view_athlete(public.program_athlete(program_id)));
create policy phases_write on public.program_phases for all to authenticated
  using (public.is_coach_of(public.program_athlete(program_id)))
  with check (public.is_coach_of(public.program_athlete(program_id)));

create policy days_select on public.program_days for select to authenticated
  using (public.can_view_athlete(public.program_athlete(program_id)));
create policy days_write on public.program_days for all to authenticated
  using (public.is_coach_of(public.program_athlete(program_id)))
  with check (public.is_coach_of(public.program_athlete(program_id)));

create policy pe_select on public.program_exercises for select to authenticated
  using (public.can_view_athlete(public.day_athlete(day_id)));
create policy pe_write on public.program_exercises for all to authenticated
  using (public.is_coach_of(public.day_athlete(day_id)))
  with check (public.is_coach_of(public.day_athlete(day_id)));

-- workout_sessions: athlete owns; coach reads
create policy sessions_select on public.workout_sessions for select to authenticated
  using (public.can_view_athlete(athlete_id));
create policy sessions_insert on public.workout_sessions for insert to authenticated
  with check (athlete_id = auth.uid() and public.program_athlete(program_id) = auth.uid()
              and public.day_athlete(program_day_id) = auth.uid());
create policy sessions_update on public.workout_sessions for update to authenticated
  using (athlete_id = auth.uid()) with check (athlete_id = auth.uid());
create policy sessions_delete on public.workout_sessions for delete to authenticated
  using (athlete_id = auth.uid());

-- set_records: athlete owns (and must match the session + program); coach reads
create policy sets_select on public.set_records for select to authenticated
  using (public.can_view_athlete(athlete_id));
create policy sets_insert on public.set_records for insert to authenticated
  with check (athlete_id = auth.uid()
              and public.session_athlete(session_id) = auth.uid()
              and public.program_exercise_athlete(program_exercise_id) = auth.uid());
create policy sets_update on public.set_records for update to authenticated
  using (athlete_id = auth.uid())
  with check (athlete_id = auth.uid()
              and public.session_athlete(session_id) = auth.uid()
              and public.program_exercise_athlete(program_exercise_id) = auth.uid());
create policy sets_delete on public.set_records for delete to authenticated
  using (athlete_id = auth.uid());

create policy fb_select on public.exercise_feedback for select to authenticated
  using (public.can_view_athlete(athlete_id));
create policy fb_insert on public.exercise_feedback for insert to authenticated
  with check (athlete_id = auth.uid() and public.session_athlete(session_id) = auth.uid()
              and public.program_exercise_athlete(program_exercise_id) = auth.uid());
create policy fb_update on public.exercise_feedback for update to authenticated
  using (athlete_id = auth.uid()) with check (athlete_id = auth.uid()
              and public.session_athlete(session_id) = auth.uid());
create policy fb_delete on public.exercise_feedback for delete to authenticated
  using (athlete_id = auth.uid());

-- body_measurements: athlete owns; coach reads
create policy bm_select on public.body_measurements for select to authenticated
  using (public.can_view_athlete(athlete_id));
create policy bm_insert on public.body_measurements for insert to authenticated
  with check (athlete_id = auth.uid());
create policy bm_update on public.body_measurements for update to authenticated
  using (athlete_id = auth.uid()) with check (athlete_id = auth.uid());
create policy bm_delete on public.body_measurements for delete to authenticated
  using (athlete_id = auth.uid());

-- coach_notes: coach writes for own athletes; athlete reads
create policy notes_select on public.coach_notes for select to authenticated
  using (public.can_view_athlete(athlete_id));
create policy notes_insert on public.coach_notes for insert to authenticated
  with check (coach_id = auth.uid() and public.is_coach_of(athlete_id));
create policy notes_update on public.coach_notes for update to authenticated
  using (coach_id = auth.uid()) with check (coach_id = auth.uid() and public.is_coach_of(athlete_id));
create policy notes_delete on public.coach_notes for delete to authenticated
  using (coach_id = auth.uid());

-- ---------------------------------------------------------------------
-- updated_at triggers
-- ---------------------------------------------------------------------
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end; $$;

create trigger t_pe_touch       before update on public.program_exercises for each row execute function public.touch_updated_at();
create trigger t_sessions_touch before update on public.workout_sessions  for each row execute function public.touch_updated_at();
create trigger t_sets_touch     before update on public.set_records       for each row execute function public.touch_updated_at();
create trigger t_fb_touch       before update on public.exercise_feedback for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------
-- Program template: creates the 8-week HYBRID STRENGTH program
-- ---------------------------------------------------------------------
create or replace function public.create_default_program(p_athlete uuid, p_start date default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_program uuid;
  v_day uuid;
  v_start date := coalesce(p_start, date_trunc('week', current_date)::date); -- Monday of this week
begin
  update public.programs set active = false where athlete_id = p_athlete and active;

  insert into public.programs (athlete_id, name, start_date, weeks)
  values (p_athlete, 'Hybrid Strength · Bloco 8 semanas', v_start, 8)
  returning id into v_program;

  insert into public.program_phases (program_id, week_from, week_to, rir_min, rir_max, label) values
    (v_program, 1, 2, 3, 3, 'Adaptação técnica'),
    (v_program, 3, 4, 2, 3, 'Acumulação'),
    (v_program, 5, 6, 2, 2, 'Intensificação'),
    (v_program, 7, 8, 1, 2, 'Pico');

  -- DAY 1 — LOWER A (Monday)
  insert into public.program_days (program_id, position, code, name, focus, weekday)
  values (v_program, 1, 'LOWER_A', 'Inferiores A', 'Quadríceps + Glúteos', 1) returning id into v_day;
  insert into public.program_exercises (day_id, exercise_id, position, sets, reps_min, reps_max, per_side, rest_seconds)
  select v_day, e.id, x.pos, x.sets, x.rmin, x.rmax, x.side, x.rest
  from (values
    ('leg-press',             1, 3, 10, 12, false, 120),
    ('hip-thrust',            2, 3, 10, 12, false, 120),
    ('bulgarian-split-squat', 3, 2, 10, 10, true,   90),
    ('leg-extension',         4, 2, 12, 15, false,  75),
    ('standing-calf-raise',   5, 3, 15, 20, false,  60),
    ('dead-bug',              6, 2, 10, 10, true,   60)
  ) as x(slug, pos, sets, rmin, rmax, side, rest)
  join public.exercises e on e.slug = x.slug;

  -- DAY 2 — LOWER B (Wednesday)
  insert into public.program_days (program_id, position, code, name, focus, weekday)
  values (v_program, 2, 'LOWER_B', 'Inferiores B', 'Posteriores + Glúteos', 3) returning id into v_day;
  insert into public.program_exercises (day_id, exercise_id, position, sets, reps_min, reps_max, per_side, rest_seconds)
  select v_day, e.id, x.pos, x.sets, x.rmin, x.rmax, x.side, x.rest
  from (values
    ('romanian-deadlift',    1, 3, 10, 10, false, 120),
    ('seated-leg-curl',      2, 3, 12, 12, false,  90),
    ('cable-glute-kickback', 3, 2, 12, 15, false,  75),
    ('hip-abductor',         4, 2, 15, 20, false,  60),
    ('lat-pulldown',         5, 3, 10, 12, false,  90),
    ('chest-press',          6, 2, 10, 12, false,  90)
  ) as x(slug, pos, sets, rmin, rmax, side, rest)
  join public.exercises e on e.slug = x.slug;

  -- DAY 3 — FULL BODY (Friday)
  insert into public.program_days (program_id, position, code, name, focus, weekday)
  values (v_program, 3, 'FULL_BODY', 'Corpo Inteiro', 'Glúteos + Superiores', 5) returning id into v_day;
  insert into public.program_exercises (day_id, exercise_id, position, sets, reps_min, reps_max, per_side, rest_seconds)
  select v_day, e.id, x.pos, x.sets, x.rmin, x.rmax, x.side, x.rest
  from (values
    ('goblet-squat',            1, 3, 10, 12, false, 120),
    ('step-up',                 2, 2, 10, 10, true,   90),
    ('back-extension',          3, 2, 12, 12, false,  90),
    ('seated-cable-row',        4, 3, 10, 12, false,  90),
    ('dumbbell-shoulder-press', 5, 2, 10, 12, false,  90),
    ('plank',                   6, 2, 30, 40, false,  60)
  ) as x(slug, pos, sets, rmin, rmax, side, rest)
  join public.exercises e on e.slug = x.slug;

  return v_program;
end; $$;
revoke execute on function public.create_default_program(uuid, date) from public, anon, authenticated;

-- New user → profile (always 'athlete') + athlete profile + program
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, role, full_name)
  values (new.id, 'athlete', coalesce(nullif(new.raw_user_meta_data ->> 'full_name', ''), split_part(new.email, '@', 1)));

  insert into public.athlete_profiles (id, age, height_cm, training_level, injuries)
  values (new.id, null, null, 'Iniciante / Intermediária', 'Nenhuma relatada');

  perform public.create_default_program(new.id);
  return new;
end; $$;

create trigger on_auth_user_created
  after insert on auth.users for each row execute function public.handle_new_user();

-- Admin-only (SQL editor): turn an account into the coach.
create or replace function public.promote_to_coach(p_email text)
returns void language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  select id into v_id from auth.users where lower(email) = lower(p_email);
  if v_id is null then raise exception 'Usuário % não encontrado', p_email; end if;
  update public.profiles set role = 'coach' where id = v_id;
  delete from public.athlete_profiles where id = v_id;
end; $$;
revoke execute on function public.promote_to_coach(text) from public, anon, authenticated;

-- Admin-only: link athlete to coach and set her initial profile.
create or replace function public.link_athlete(p_athlete_email text, p_coach_email text)
returns void language plpgsql security definer set search_path = public as $$
declare v_a uuid; v_c uuid;
begin
  select id into v_a from auth.users where lower(email) = lower(p_athlete_email);
  select id into v_c from auth.users where lower(email) = lower(p_coach_email);
  if v_a is null or v_c is null then raise exception 'Atleta ou treinador não encontrado'; end if;
  if not exists (select 1 from public.profiles where id = v_c and role = 'coach') then
    raise exception '% não é treinador', p_coach_email;
  end if;
  update public.athlete_profiles set coach_id = v_c where id = v_a;
end; $$;
revoke execute on function public.link_athlete(text, text) from public, anon, authenticated;

-- Athlete (or coach) confirms a recommended load increase. Never automatic.
create or replace function public.accept_load(p_program_exercise uuid, p_load numeric)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_load is null or p_load < 0 or p_load > 500 then raise exception 'Carga inválida'; end if;
  if not public.can_view_athlete(public.program_exercise_athlete(p_program_exercise)) then
    raise exception 'Sem permissão';
  end if;
  update public.program_exercises set target_load_kg = p_load where id = p_program_exercise;
end; $$;
revoke execute on function public.accept_load(uuid, numeric) from public, anon;
grant execute on function public.accept_load(uuid, numeric) to authenticated;

-- Coach can restart the block (e.g. new start date) for one of their athletes.
create or replace function public.coach_set_program_start(p_program uuid, p_start date)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.can_view_athlete(public.program_athlete(p_program)) then raise exception 'Sem permissão'; end if;
  update public.programs set start_date = p_start where id = p_program;
end; $$;
revoke execute on function public.coach_set_program_start(uuid, date) from public, anon;
grant execute on function public.coach_set_program_start(uuid, date) to authenticated;

-- ---------------------------------------------------------------------
-- Storage: private bucket for progress photos  (path: <athlete_id>/<file>)
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('progress-photos', 'progress-photos', false, 10485760, array['image/jpeg','image/png','image/webp','image/heic'])
on conflict (id) do nothing;

create policy photos_select on storage.objects for select to authenticated
  using (bucket_id = 'progress-photos' and public.can_view_athlete(((storage.foldername(name))[1])::uuid));
create policy photos_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'progress-photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy photos_delete on storage.objects for delete to authenticated
  using (bucket_id = 'progress-photos' and (storage.foldername(name))[1] = auth.uid()::text);
