-- Invite links: each coach has a code; a client who signs up through
-- https://<app>/?convite=<code> is linked to that coach automatically.

alter table public.profiles add column if not exists invite_code text unique;

-- Coach: returns (and creates on first use) the personal invite code.
create or replace function public.my_invite_code()
returns text language plpgsql security definer set search_path = public as $$
declare v text;
begin
  if not public.is_coach() then raise exception 'Apenas treinadores têm link de convite'; end if;
  select invite_code into v from public.profiles where id = auth.uid();
  if v is null then
    loop
      v := substr(md5(random()::text || clock_timestamp()::text || auth.uid()::text), 1, 10);
      exit when not exists (select 1 from public.profiles where invite_code = v);
    end loop;
    update public.profiles set invite_code = v where id = auth.uid();
  end if;
  return v;
end; $$;
revoke execute on function public.my_invite_code() from public, anon;
grant execute on function public.my_invite_code() to authenticated;

-- Coach: replace the code (old links stop working).
create or replace function public.reset_invite_code()
returns text language plpgsql security definer set search_path = public as $$
begin
  if not public.is_coach() then raise exception 'Apenas treinadores têm link de convite'; end if;
  update public.profiles set invite_code = null where id = auth.uid();
  return public.my_invite_code();
end; $$;
revoke execute on function public.reset_invite_code() from public, anon;
grant execute on function public.reset_invite_code() to authenticated;

-- Athlete without a coach joins one with a code (e.g. signed up before receiving the link).
create or replace function public.join_coach(p_code text)
returns boolean language plpgsql security definer set search_path = public as $$
declare v_coach uuid;
begin
  select id into v_coach from public.profiles where invite_code = lower(trim(p_code)) and role = 'coach';
  if v_coach is null then return false; end if;
  update public.athlete_profiles set coach_id = v_coach where id = auth.uid() and coach_id is null;
  return found;
end; $$;
revoke execute on function public.join_coach(text) from public, anon;
grant execute on function public.join_coach(text) to authenticated;

-- New user: same as before, plus
--  * the very first account of a fresh install (no coach yet, no invite) becomes the coach;
--  * automatic link when the sign-up carried an invite code.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_coach uuid;
begin
  if not exists (select 1 from public.profiles where role = 'coach')
     and coalesce(new.raw_user_meta_data ->> 'invite', '') = ''
     and not exists (select 1 from public.profiles) then
    insert into public.profiles (id, role, full_name)
    values (new.id, 'coach', coalesce(nullif(new.raw_user_meta_data ->> 'full_name', ''), split_part(new.email, '@', 1)));
    return new;
  end if;

  insert into public.profiles (id, role, full_name)
  values (new.id, 'athlete', coalesce(nullif(new.raw_user_meta_data ->> 'full_name', ''), split_part(new.email, '@', 1)));

  select id into v_coach from public.profiles
   where invite_code = lower(trim(coalesce(new.raw_user_meta_data ->> 'invite', ''))) and role = 'coach';

  insert into public.athlete_profiles (id, coach_id, age, height_cm, training_level, injuries)
  values (new.id, v_coach, null, null, 'Iniciante / Intermediária', 'Nenhuma relatada');

  perform public.create_default_program(new.id);
  return new;
end; $$;
