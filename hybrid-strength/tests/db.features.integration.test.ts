// Chat, notice board, water, athlete plan changes and invite links — against local Supabase.
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { execFileSync } from 'node:child_process'
import { beforeAll, describe, expect, it } from 'vitest'

const URL = process.env.SUPABASE_URL ?? 'http://127.0.0.1:54321'
const ANON = process.env.SUPABASE_ANON_KEY ?? 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0'
const DB = process.env.SUPABASE_DB_URL ?? 'postgresql://postgres:postgres@127.0.0.1:54322/postgres'
const sql = (q: string) => execFileSync('psql', [DB, '-v', 'ON_ERROR_STOP=1', '-tAc', q], { encoding: 'utf8' }).trim()
const PASS = 'senha-forte-123'
const stamp = Date.now()
const client = () => createClient(URL, ANON, { auth: { persistSession: false, autoRefreshToken: false } })

async function signUp(email: string, meta: Record<string, string> = {}): Promise<{ c: SupabaseClient; id: string }> {
  const c = client()
  const { data, error } = await c.auth.signUp({ email, password: PASS, options: { data: { full_name: email.split('@')[0], ...meta } } })
  if (error) throw error
  return { c, id: data.user!.id }
}

let coach: { c: SupabaseClient; id: string }, other: { c: SupabaseClient; id: string }
let invited: { c: SupabaseClient; id: string }, stranger: { c: SupabaseClient; id: string }
let code = ''

beforeAll(async () => {
  // a fresh install makes its first account the coach — make sure one exists first
  await client().auth.signUp({ email: `bootstrap-${stamp}@test.dev`, password: PASS })
  coach = await signUp(`coachf-${stamp}@test.dev`)
  other = await signUp(`coachg-${stamp}@test.dev`)
  sql(`select public.promote_to_coach('coachf-${stamp}@test.dev'); select public.promote_to_coach('coachg-${stamp}@test.dev');`)
  await coach.c.auth.signInWithPassword({ email: `coachf-${stamp}@test.dev`, password: PASS })
  await other.c.auth.signInWithPassword({ email: `coachg-${stamp}@test.dev`, password: PASS })
})

describe('invite links', () => {
  it('coach gets a stable code; athletes cannot get one', async () => {
    const { data, error } = await coach.c.rpc('my_invite_code')
    expect(error).toBeNull()
    code = data as string
    expect(code).toMatch(/^[0-9a-f]{10}$/)
    const again = await coach.c.rpc('my_invite_code')
    expect(again.data).toBe(code)
    stranger = await signUp(`stranger-${stamp}@test.dev`)
    const { error: e2 } = await stranger.c.rpc('my_invite_code')
    expect(e2).not.toBeNull()
  })
  it('signing up through the link links the client to the coach automatically', async () => {
    invited = await signUp(`cliente-${stamp}@test.dev`, { invite: code })
    expect(sql(`select coach_id from public.athlete_profiles where id = '${invited.id}'`)).toBe(coach.id)
    const { data } = await coach.c.from('athlete_profiles').select('id').eq('id', invited.id)
    expect(data).toHaveLength(1)
    // the client got the default 8-week program
    expect(sql(`select count(*) from public.programs where athlete_id = '${invited.id}' and active`)).toBe('1')
  })
  it('an existing athlete without coach can join with a code; a wrong code does nothing', async () => {
    const bad = await stranger.c.rpc('join_coach', { p_code: 'nope' })
    expect(bad.data).toBe(false)
    const ok = await stranger.c.rpc('join_coach', { p_code: code })
    expect(ok.data).toBe(true)
    // cannot be "stolen" by another coach's code afterwards
    const otherCode = (await other.c.rpc('my_invite_code')).data as string
    const steal = await stranger.c.rpc('join_coach', { p_code: otherCode })
    expect(steal.data).toBe(false)
    expect(sql(`select coach_id from public.athlete_profiles where id = '${stranger.id}'`)).toBe(coach.id)
  })
  it('reset makes old links stop working', async () => {
    const fresh = (await coach.c.rpc('reset_invite_code')).data as string
    expect(fresh).not.toBe(code)
    const late = await signUp(`late-${stamp}@test.dev`, { invite: code })
    expect(sql(`select coalesce(coach_id::text,'none') from public.athlete_profiles where id = '${late.id}'`)).toBe('none')
  })
})

describe('chat', () => {
  it('athlete and coach exchange messages; read receipts; nobody else sees them', async () => {
    const m1 = await invited.c.from('messages').insert({ athlete_id: invited.id, sender: 'athlete', body: 'Oi treinador!' }).select().single()
    expect(m1.error).toBeNull()
    const m2 = await coach.c.from('messages').insert({ athlete_id: invited.id, sender: 'coach', body: 'Oi! Bora treinar.' }).select().single()
    expect(m2.error).toBeNull()
    // spoofing the sender role is refused
    const spoof = await invited.c.from('messages').insert({ athlete_id: invited.id, sender: 'coach', body: 'fake' })
    expect(spoof.error).not.toBeNull()
    // other coach / other athlete see nothing and cannot write
    expect((await other.c.from('messages').select('*').eq('athlete_id', invited.id)).data).toEqual([])
    expect((await stranger.c.from('messages').select('*').eq('athlete_id', invited.id)).data).toEqual([])
    const intrude = await other.c.from('messages').insert({ athlete_id: invited.id, sender: 'coach', body: 'x' })
    expect(intrude.error).not.toBeNull()
    // receiver marks as read; sender cannot change body
    const r = await invited.c.from('messages').update({ read_at: new Date().toISOString() }).eq('id', m2.data!.id).select()
    expect(r.data).toHaveLength(1)
    await coach.c.from('messages').update({ body: 'edited' }).eq('id', m2.data!.id)
    expect(sql(`select body from public.messages where id = '${m2.data!.id}'`)).toBe('Oi! Bora treinar.')
  })
})

describe('notice board', () => {
  it('coach publishes; own athletes read; others do not; athletes cannot post', async () => {
    const a = await coach.c.from('announcements').insert({ title: 'Feriado', body: 'Treino na quinta', pinned: true }).select().single()
    expect(a.error).toBeNull()
    expect((await invited.c.from('announcements').select('title')).data!.map((x) => x.title)).toContain('Feriado')
    expect((await other.c.from('announcements').select('title').eq('id', a.data!.id)).data).toEqual([])
    const late = await signUp(`solo-${stamp}@test.dev`)
    expect((await late.c.from('announcements').select('title').eq('id', a.data!.id)).data).toEqual([])
    const post = await invited.c.from('announcements').insert({ title: 'hack', body: '' })
    expect(post.error).not.toBeNull()
  })
})

describe('water', () => {
  it('athlete upserts her day; coach reads; nobody else writes', async () => {
    const day = '2026-11-30'
    const w1 = await invited.c.from('water_logs').upsert({ athlete_id: invited.id, day, ml: 750 }, { onConflict: 'athlete_id,day' }).select().single()
    expect(w1.error).toBeNull()
    const w2 = await invited.c.from('water_logs').upsert({ athlete_id: invited.id, day, ml: 1250 }, { onConflict: 'athlete_id,day' }).select().single()
    expect(w2.data!.ml).toBe(1250)
    expect((await coach.c.from('water_logs').select('ml').eq('athlete_id', invited.id)).data).toEqual([{ ml: 1250 }])
    const bad = await coach.c.from('water_logs').insert({ athlete_id: invited.id, day: '2026-12-01', ml: 100 })
    expect(bad.error).not.toBeNull()
  })
})

describe('athlete plan changes', () => {
  it('swap flags the change, swapping back clears it, coach approves; others are refused', async () => {
    const pe = sql(`select pe.id from public.program_exercises pe join public.program_days d on d.id = pe.day_id join public.programs p on p.id = d.program_id join public.exercises e on e.id = pe.exercise_id where p.athlete_id = '${invited.id}' and e.slug = 'leg-press'`)
    const legPress = sql(`select id from public.exercises where slug = 'leg-press'`)
    const hack = sql(`select id from public.exercises where slug = 'hack-squat'`)
    const s1 = await invited.c.rpc('athlete_swap_exercise', { p_program_exercise: pe, p_exercise: hack })
    expect(s1.error).toBeNull()
    expect(s1.data).toMatchObject({ exercise_id: hack, athlete_change: 'swapped', original_exercise_id: legPress })
    const back = await invited.c.rpc('athlete_swap_exercise', { p_program_exercise: pe, p_exercise: legPress })
    expect(back.data).toMatchObject({ exercise_id: legPress, athlete_change: null, original_exercise_id: null })
    await invited.c.rpc('athlete_swap_exercise', { p_program_exercise: pe, p_exercise: hack })
    // another athlete / coach cannot use the athlete RPC on her plan
    expect((await stranger.c.rpc('athlete_swap_exercise', { p_program_exercise: pe, p_exercise: legPress })).error).not.toBeNull()
    // coach sees and approves
    const { data: seen } = await coach.c.from('program_exercises').select('athlete_change').eq('id', pe).single()
    expect(seen!.athlete_change).toBe('swapped')
    const ok = await coach.c.from('program_exercises').update({ athlete_change: null, original_exercise_id: null }).eq('id', pe).select()
    expect(ok.data).toHaveLength(1)
  })
  it('add / remove own added exercise; cannot remove the coach’s exercises', async () => {
    const day = sql(`select d.id from public.program_days d join public.programs p on p.id = d.program_id where p.athlete_id = '${invited.id}' and d.position = 1`)
    const ex = sql(`select id from public.exercises where slug = 'monster-walk'`)
    const add = await invited.c.rpc('athlete_add_exercise', { p_day: day, p_exercise: ex })
    expect(add.error).toBeNull()
    expect(add.data).toMatchObject({ athlete_change: 'added', sets: 3 })
    const coachPe = sql(`select pe.id from public.program_exercises pe where pe.day_id = '${day}' and pe.athlete_change is null limit 1`)
    await invited.c.rpc('athlete_remove_added_exercise', { p_program_exercise: coachPe })
    expect(sql(`select count(*) from public.program_exercises where id = '${coachPe}'`)).toBe('1')
    await invited.c.rpc('athlete_remove_added_exercise', { p_program_exercise: (add.data as { id: string }).id })
    expect(sql(`select count(*) from public.program_exercises where id = '${(add.data as { id: string }).id}'`)).toBe('0')
  })
})
