-- =====================================================================
-- Run ONCE in Supabase → SQL Editor, AFTER both people created their
-- accounts in the app ("Criar conta"). Replace the two e-mails.
-- =====================================================================

-- 1) Make the coach account a coach (removes its athlete program)
select public.promote_to_coach('EMAIL-DO-TREINADOR@exemplo.com');

-- 2) Link the athlete to the coach
select public.link_athlete('EMAIL-DA-ATLETA@exemplo.com', 'EMAIL-DO-TREINADOR@exemplo.com');

-- 3) Initial athlete profile (weight is NOT set here on purpose — she records it in the app)
update public.athlete_profiles
   set age = 27, height_cm = 160,
       training_level = 'Iniciante / Intermediária',
       injuries = 'Nenhuma relatada'
 where id = (select id from auth.users where lower(email) = lower('EMAIL-DA-ATLETA@exemplo.com'));

-- 4) (optional) Set the program start date (Monday of week 1)
-- update public.programs set start_date = '2026-11-16'
--  where active and athlete_id = (select id from auth.users where lower(email) = lower('EMAIL-DA-ATLETA@exemplo.com'));

-- 5) Recommended: after both accounts exist, disable new sign-ups
--    Dashboard → Authentication → Sign In / Providers → turn OFF "Allow new users to sign up".
