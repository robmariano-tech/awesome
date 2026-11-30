-- Chat, info board, water tracking, goal type and athlete plan changes.

-- goal type on the athlete profile
alter table public.athlete_profiles add column if not exists goal_type text
  check (goal_type in ('lose_fat','gain_muscle','recomp','performance'));
grant update (goal_type) on public.athlete_profiles to authenticated;

-- athlete changes to the coach's plan
alter table public.program_exercises add column if not exists athlete_change text check (athlete_change in ('swapped','added'));
alter table public.program_exercises add column if not exists original_exercise_id uuid references public.exercises (id);

-- ------------------------------------------------------------------ chat
create table public.messages (
  id          uuid primary key default gen_random_uuid(),
  athlete_id  uuid not null references public.athlete_profiles (id) on delete cascade,
  sender      text not null check (sender in ('coach','athlete')),
  sender_id   uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  body        text not null check (length(body) between 1 and 4000),
  created_at  timestamptz not null default now(),
  read_at     timestamptz
);
create index on public.messages (athlete_id, created_at);
alter table public.messages enable row level security;
revoke all on public.messages from anon;

create policy messages_select on public.messages for select to authenticated
  using (public.can_view_athlete(athlete_id));
create policy messages_insert on public.messages for insert to authenticated
  with check (
    sender_id = auth.uid() and (
      (sender = 'athlete' and athlete_id = auth.uid())
      or (sender = 'coach' and public.is_coach_of(athlete_id))
    )
  );
-- only the read receipt can change, and only by the receiver
create policy messages_mark_read on public.messages for update to authenticated
  using (public.can_view_athlete(athlete_id) and sender_id <> auth.uid())
  with check (public.can_view_athlete(athlete_id) and sender_id <> auth.uid());
revoke update on public.messages from authenticated;
grant update (read_at) on public.messages to authenticated;

-- ------------------------------------------------------------------ info board
create table public.announcements (
  id          uuid primary key default gen_random_uuid(),
  coach_id    uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  title       text not null check (length(title) between 1 and 200),
  body        text not null default '' check (length(body) <= 5000),
  pinned      boolean not null default false,
  created_at  timestamptz not null default now()
);
alter table public.announcements enable row level security;
revoke all on public.announcements from anon;

create policy announcements_select on public.announcements for select to authenticated
  using (
    coach_id = auth.uid()
    or exists (select 1 from public.athlete_profiles a where a.id = auth.uid() and a.coach_id = announcements.coach_id)
  );
create policy announcements_write on public.announcements for all to authenticated
  using (coach_id = auth.uid() and public.is_coach())
  with check (coach_id = auth.uid() and public.is_coach());

-- ------------------------------------------------------------------ water
create table public.water_logs (
  id          uuid primary key default gen_random_uuid(),
  athlete_id  uuid not null references public.athlete_profiles (id) on delete cascade,
  day         date not null,
  ml          int  not null check (ml between 0 and 10000),
  updated_at  timestamptz not null default now(),
  unique (athlete_id, day)
);
alter table public.water_logs enable row level security;
revoke all on public.water_logs from anon;
create policy water_select on public.water_logs for select to authenticated using (public.can_view_athlete(athlete_id));
create policy water_insert on public.water_logs for insert to authenticated with check (athlete_id = auth.uid());
create policy water_update on public.water_logs for update to authenticated using (athlete_id = auth.uid()) with check (athlete_id = auth.uid());
create trigger t_water_touch before update on public.water_logs for each row execute function public.touch_updated_at();

-- ------------------------------------------------------------------ athlete plan changes (RPC)
create or replace function public.athlete_swap_exercise(p_program_exercise uuid, p_exercise uuid)
returns public.program_exercises language plpgsql security definer set search_path = public as $$
declare r public.program_exercises;
begin
  if public.program_exercise_athlete(p_program_exercise) is distinct from auth.uid() then raise exception 'Sem permissão'; end if;
  if not exists (select 1 from public.exercises where id = p_exercise) then raise exception 'Exercício inválido'; end if;
  select * into r from public.program_exercises where id = p_program_exercise;
  update public.program_exercises set
    exercise_id = p_exercise,
    target_load_kg = null,
    original_exercise_id = case
      when r.athlete_change = 'added' then null
      when coalesce(r.original_exercise_id, r.exercise_id) = p_exercise then null
      else coalesce(r.original_exercise_id, r.exercise_id) end,
    athlete_change = case
      when r.athlete_change = 'added' then 'added'
      when coalesce(r.original_exercise_id, r.exercise_id) = p_exercise then null
      else 'swapped' end
  where id = p_program_exercise
  returning * into r;
  return r;
end; $$;

create or replace function public.athlete_add_exercise(p_day uuid, p_exercise uuid)
returns public.program_exercises language plpgsql security definer set search_path = public as $$
declare r public.program_exercises;
begin
  if public.day_athlete(p_day) is distinct from auth.uid() then raise exception 'Sem permissão'; end if;
  if (select count(*) from public.program_exercises where day_id = p_day and athlete_change = 'added') >= 6 then
    raise exception 'Limite de exercícios adicionados atingido';
  end if;
  insert into public.program_exercises (day_id, exercise_id, position, sets, reps_min, reps_max, per_side, rest_seconds, athlete_change)
  values (p_day, p_exercise, coalesce((select max(position) from public.program_exercises where day_id = p_day), 0) + 1, 3, 10, 12, false, 90, 'added')
  returning * into r;
  return r;
end; $$;

create or replace function public.athlete_remove_added_exercise(p_program_exercise uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if public.program_exercise_athlete(p_program_exercise) is distinct from auth.uid() then raise exception 'Sem permissão'; end if;
  delete from public.program_exercises where id = p_program_exercise and athlete_change = 'added';
end; $$;

revoke execute on function public.athlete_swap_exercise(uuid, uuid) from public, anon;
revoke execute on function public.athlete_add_exercise(uuid, uuid) from public, anon;
revoke execute on function public.athlete_remove_added_exercise(uuid) from public, anon;
grant execute on function public.athlete_swap_exercise(uuid, uuid) to authenticated;
grant execute on function public.athlete_add_exercise(uuid, uuid) to authenticated;
grant execute on function public.athlete_remove_added_exercise(uuid) to authenticated;
