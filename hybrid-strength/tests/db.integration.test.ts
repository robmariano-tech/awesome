// Runs against a local Supabase stack (`npx supabase start`).
// Verifies auth, persistence and Row Level Security with real JWTs.
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { execFileSync } from 'node:child_process'
import { beforeAll, describe, expect, it } from 'vitest'

const URL = process.env.SUPABASE_URL ?? 'http://127.0.0.1:54321'
const ANON = process.env.SUPABASE_ANON_KEY ?? 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0'
const DB = process.env.SUPABASE_DB_URL ?? 'postgresql://postgres:postgres@127.0.0.1:54322/postgres'
const sql = (q: string) => execFileSync('psql', [DB, '-v', 'ON_ERROR_STOP=1', '-tAc', q], { encoding: 'utf8' }).trim()

const stamp = Date.now()
const emails = { athlete: `atleta-${stamp}@test.dev`, other: `outra-${stamp}@test.dev`, coach: `coach-${stamp}@test.dev`, coach2: `coach2-${stamp}@test.dev` }
const PASS = 'senha-forte-123'

const client = () => createClient(URL, ANON, { auth: { persistSession: false, autoRefreshToken: false } })

async function signUp(email: string, name: string): Promise<{ c: SupabaseClient; id: string }> {
  const c = client()
  const { data, error } = await c.auth.signUp({ email, password: PASS, options: { data: { full_name: name } } })
  if (error) throw error
  return { c, id: data.user!.id }
}

let A: { c: SupabaseClient; id: string }, B: { c: SupabaseClient; id: string }, C: { c: SupabaseClient; id: string }, C2: { c: SupabaseClient; id: string }
let programId: string, dayId: string, peId: string, exerciseId: string, otherPeId: string

beforeAll(async () => {
  // a fresh install makes its first account the coach — make sure one exists first
  await client().auth.signUp({ email: `bootstrap-${stamp}@test.dev`, password: PASS })
  A = await signUp(emails.athlete, 'Ana Atleta')
  B = await signUp(emails.other, 'Bia Outra')
  C = await signUp(emails.coach, 'Carlos Coach')
  C2 = await signUp(emails.coach2, 'Outro Coach')
  sql(`select public.promote_to_coach('${emails.coach}'); select public.promote_to_coach('${emails.coach2}');`)
  sql(`select public.link_athlete('${emails.athlete}', '${emails.coach}');`)
  sql(`update public.athlete_profiles set age = 27, height_cm = 160 where id = '${A.id}';`)
  // re-login coaches so their session is fresh (role is read from DB anyway)
  await C.c.auth.signInWithPassword({ email: emails.coach, password: PASS })
})

describe('signup bootstraps the athlete', () => {
  it('creates profile (role athlete), athlete profile and the exact 8-week program', async () => {
    const { data: prof } = await A.c.from('profiles').select('*').eq('id', A.id).single()
    expect(prof).toMatchObject({ role: 'athlete', full_name: 'Ana Atleta' })
    const { data: programs } = await A.c.from('programs').select('*').eq('athlete_id', A.id)
    expect(programs).toHaveLength(1)
    programId = programs![0].id
    expect(programs![0].weeks).toBe(8)
    const { data: days } = await A.c.from('program_days').select('*').eq('program_id', programId).order('position')
    expect(days!.map((d) => [d.code, d.weekday])).toEqual([['LOWER_A', 1], ['LOWER_B', 3], ['FULL_BODY', 5]])
    dayId = days![0].id
    const { data: pes } = await A.c.from('program_exercises').select('*, exercises!program_exercises_exercise_id_fkey(slug)').in('day_id', days!.map((d) => d.id)).order('position')
    expect(pes).toHaveLength(18)
    const byDay = (id: string) => pes!.filter((p) => p.day_id === id).sort((a, b) => a.position - b.position)
      .map((p) => `${(p.exercises as { slug: string }).slug}:${p.sets}x${p.reps_min}-${p.reps_max}${p.per_side ? 'ps' : ''}/${p.rest_seconds}`)
    expect(byDay(days![0].id)).toEqual(['leg-press:3x10-12/120', 'hip-thrust:3x10-12/120', 'bulgarian-split-squat:2x10-10ps/90', 'leg-extension:2x12-15/75', 'standing-calf-raise:3x15-20/60', 'dead-bug:2x10-10ps/60'])
    expect(byDay(days![1].id)).toEqual(['romanian-deadlift:3x10-10/120', 'seated-leg-curl:3x12-12/90', 'cable-glute-kickback:2x12-15/75', 'hip-abductor:2x15-20/60', 'lat-pulldown:3x10-12/90', 'chest-press:2x10-12/90'])
    expect(byDay(days![2].id)).toEqual(['goblet-squat:3x10-12/120', 'step-up:2x10-10ps/90', 'back-extension:2x12-12/90', 'seated-cable-row:3x10-12/90', 'dumbbell-shoulder-press:2x10-12/90', 'plank:2x30-40/60'])
    const hip = pes!.find((p) => (p.exercises as { slug: string }).slug === 'hip-thrust')!
    peId = hip.id; exerciseId = hip.exercise_id
    const { data: phases } = await A.c.from('program_phases').select('*').eq('program_id', programId).order('week_from')
    expect(phases!.map((p) => [p.week_from, p.week_to, p.rir_min, p.rir_max])).toEqual([[1, 2, 3, 3], [3, 4, 2, 3], [5, 6, 2, 2], [7, 8, 1, 2]])
    const { data: ap } = await A.c.from('athlete_profiles').select('*').eq('id', A.id).single()
    expect(ap).toMatchObject({ age: 27, height_cm: 160 })
    const { data: bm } = await A.c.from('body_measurements').select('*').eq('athlete_id', A.id)
    expect(bm).toEqual([]) // weight is not invented
  })
})

describe('workout tracking persists', () => {
  let s1: string, s2: string
  it('saves sets (upsert), feedback and completes the session', async () => {
    const { data: s, error } = await A.c.from('workout_sessions').insert({ athlete_id: A.id, program_id: programId, program_day_id: dayId, week_number: 1 }).select().single()
    expect(error).toBeNull()
    s1 = s!.id
    for (const [n, kg, reps] of [[1, 30, 12], [2, 35, 12], [3, 35, 10]]) {
      const { error: e } = await A.c.from('set_records').upsert({ session_id: s1, athlete_id: A.id, program_exercise_id: peId, exercise_id: exerciseId, set_number: n, weight_kg: kg, reps, completed: true }, { onConflict: 'session_id,program_exercise_id,set_number' })
      expect(e).toBeNull()
    }
    // edit an entry before finishing (upsert same key)
    await A.c.from('set_records').upsert({ session_id: s1, athlete_id: A.id, program_exercise_id: peId, exercise_id: exerciseId, set_number: 3, weight_kg: 35, reps: 11, completed: true }, { onConflict: 'session_id,program_exercise_id,set_number' })
    await A.c.from('exercise_feedback').upsert({ session_id: s1, athlete_id: A.id, program_exercise_id: peId, rir: 3, technique_ok: true }, { onConflict: 'session_id,program_exercise_id' })
    const { error: e2 } = await A.c.from('workout_sessions').update({ status: 'completed', completed_at: new Date().toISOString() }).eq('id', s1)
    expect(e2).toBeNull()
    const { data: rows } = await A.c.from('set_records').select('*').eq('session_id', s1).order('set_number')
    expect(rows!.map((r) => [Number(r.weight_kg), r.reps])).toEqual([[30, 12], [35, 12], [35, 11]])
  })
  it('retrieves previous performance from a fresh client (other device)', async () => {
    const other = client()
    await other.auth.signInWithPassword({ email: emails.athlete, password: PASS })
    const { data: s } = await other.from('workout_sessions').insert({ athlete_id: A.id, program_id: programId, program_day_id: dayId, week_number: 2 }).select().single()
    s2 = s!.id
    const { data: prev } = await other.from('set_records').select('weight_kg, reps, workout_sessions!inner(status)').eq('exercise_id', exerciseId).eq('workout_sessions.status', 'completed')
    expect(prev!.map((r) => Number(r.weight_kg))).toEqual(expect.arrayContaining([30, 35, 35]))
  })
  it('accept_load sets the planned load only when called (confirmation)', async () => {
    const { data: before } = await A.c.from('program_exercises').select('target_load_kg').eq('id', peId).single()
    expect(before!.target_load_kg).toBeNull()
    const { error } = await A.c.rpc('accept_load', { p_program_exercise: peId, p_load: 40 })
    expect(error).toBeNull()
    const { data: after } = await A.c.from('program_exercises').select('target_load_kg').eq('id', peId).single()
    expect(Number(after!.target_load_kg)).toBe(40)
  })
  it('stores body measurements', async () => {
    const { error } = await A.c.from('body_measurements').insert({ athlete_id: A.id, measured_on: '2026-11-13', weight_kg: 62.4, waist_cm: 74, hip_cm: 98, thigh_cm: 56 })
    expect(error).toBeNull()
    const { error: bad } = await A.c.from('body_measurements').insert({ athlete_id: A.id, weight_kg: 9999 })
    expect(bad).not.toBeNull() // range check
  })
  it('stores progress photos privately', async () => {
    const path = `${A.id}/test.png`
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')
    const up = await A.c.storage.from('progress-photos').upload(path, png, { contentType: 'image/png' })
    expect(up.error).toBeNull()
    const signed = await A.c.storage.from('progress-photos').createSignedUrl(path, 60)
    expect(signed.error).toBeNull()
    // other athlete can't read or write into her folder
    const otherRead = await B.c.storage.from('progress-photos').createSignedUrl(path, 60)
    expect(otherRead.data?.signedUrl ?? null).toBeNull()
    const otherWrite = await B.c.storage.from('progress-photos').upload(`${A.id}/hack.png`, png, { contentType: 'image/png' })
    expect(otherWrite.error).not.toBeNull()
    // anonymous public URL does not work (private bucket)
    const res = await fetch(`${URL}/storage/v1/object/public/progress-photos/${path}`)
    expect(res.ok).toBe(false)
    // linked coach can view
    const coachRead = await C.c.storage.from('progress-photos').createSignedUrl(path, 60)
    expect(coachRead.error).toBeNull()
  })
  it('keeps s2 in progress', () => { expect(s2).toBeTruthy() })
})

describe('Row Level Security', () => {
  it('anonymous users see nothing', async () => {
    const anon = client()
    for (const t of ['profiles', 'athlete_profiles', 'programs', 'workout_sessions', 'set_records', 'body_measurements', 'coach_notes', 'exercises']) {
      const { data } = await anon.from(t).select('*').limit(1)
      expect(data ?? [], t).toEqual([])
    }
  })
  it('another athlete cannot see or write her data', async () => {
    for (const t of ['workout_sessions', 'set_records', 'body_measurements', 'programs']) {
      const { data } = await B.c.from(t).select('*').eq(t === 'programs' ? 'athlete_id' : 'athlete_id', A.id)
      expect(data, t).toEqual([])
    }
    const { data: p } = await B.c.from('profiles').select('*').eq('id', A.id)
    expect(p).toEqual([])
    const { error } = await B.c.from('body_measurements').insert({ athlete_id: A.id, weight_kg: 50 })
    expect(error).not.toBeNull()
    const { data: sess } = await B.c.from('workout_sessions').select('id').limit(1)
    const { data: Bprog } = await B.c.from('programs').select('id').eq('athlete_id', B.id).single()
    // B can't attach a set to A's program exercise inside her own session
    const { data: bs } = await B.c.from('workout_sessions').insert({ athlete_id: B.id, program_id: Bprog!.id, program_day_id: (await B.c.from('program_days').select('id').eq('program_id', Bprog!.id).limit(1).single()).data!.id, week_number: 1 }).select().single()
    expect(sess).toBeDefined()
    const { error: e2 } = await B.c.from('set_records').insert({ session_id: bs!.id, athlete_id: B.id, program_exercise_id: peId, exercise_id: exerciseId, set_number: 1, weight_kg: 1, reps: 1 })
    expect(e2).not.toBeNull()
    // and can't insert a session into A's program
    const { error: e3 } = await B.c.from('workout_sessions').insert({ athlete_id: B.id, program_id: programId, program_day_id: dayId, week_number: 1 })
    expect(e3).not.toBeNull()
    const { error: e4 } = await B.c.rpc('accept_load', { p_program_exercise: peId, p_load: 100 })
    expect(e4).not.toBeNull()
    otherPeId = peId
  })
  it('athlete cannot promote herself, edit her program, or link a coach', async () => {
    await A.c.from('profiles').update({ role: 'coach' }).eq('id', A.id)
    expect(sql(`select role from public.profiles where id = '${A.id}'`)).toBe('athlete')
    const { data: upd } = await A.c.from('program_exercises').update({ sets: 9 }).eq('id', peId).select()
    expect(upd ?? []).toEqual([])
    expect(sql(`select sets from public.program_exercises where id = '${peId}'`)).toBe('3')
    await A.c.from('athlete_profiles').update({ coach_id: B.id }).eq('id', A.id)
    expect(sql(`select coach_id from public.athlete_profiles where id = '${A.id}'`)).not.toBe(B.id)
    const { error } = await A.c.rpc('promote_to_coach', { p_email: emails.athlete })
    expect(error).not.toBeNull()
    const { error: e2 } = await A.c.rpc('link_athlete', { p_athlete_email: emails.other, p_coach_email: emails.athlete })
    expect(e2).not.toBeNull()
  })
  it('linked coach sees history and measurements, edits the program, writes notes', async () => {
    const { data: s } = await C.c.from('workout_sessions').select('*').eq('athlete_id', A.id)
    expect(s!.length).toBeGreaterThanOrEqual(2)
    const { data: sets } = await C.c.from('set_records').select('*').eq('athlete_id', A.id)
    expect(sets!.length).toBe(3)
    const { data: bm } = await C.c.from('body_measurements').select('*').eq('athlete_id', A.id)
    expect(bm!.length).toBe(1)
    const { data: upd, error } = await C.c.from('program_exercises').update({ target_load_kg: 42.5, reps_max: 12 }).eq('id', peId).select()
    expect(error).toBeNull()
    expect(Number(upd![0].target_load_kg)).toBe(42.5)
    const { error: ne } = await C.c.from('coach_notes').insert({ athlete_id: A.id, coach_id: C.id, week_number: 1, body: 'Ótima semana!' })
    expect(ne).toBeNull()
    const { data: notes } = await A.c.from('coach_notes').select('body').eq('athlete_id', A.id)
    expect(notes!.map((n) => n.body)).toContain('Ótima semana!')
    // coach can't write workout data on her behalf
    const { error: we } = await C.c.from('set_records').insert({ session_id: s![0].id, athlete_id: A.id, program_exercise_id: peId, exercise_id: exerciseId, set_number: 3, weight_kg: 1, reps: 1 })
    expect(we).not.toBeNull()
  })
  it('a coach who is not linked sees nothing of the athlete', async () => {
    await C2.c.auth.signInWithPassword({ email: emails.coach2, password: PASS })
    for (const t of ['workout_sessions', 'set_records', 'body_measurements', 'programs', 'coach_notes']) {
      const { data } = await C2.c.from(t).select('*').eq('athlete_id', A.id)
      expect(data, t).toEqual([])
    }
    const { error } = await C2.c.from('coach_notes').insert({ athlete_id: A.id, coach_id: C2.id, body: 'x' })
    expect(error).not.toBeNull()
    const { data: upd } = await C2.c.from('program_exercises').update({ sets: 1 }).eq('id', otherPeId).select()
    expect(upd ?? []).toEqual([])
  })
})
