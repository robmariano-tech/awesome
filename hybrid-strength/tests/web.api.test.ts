// Security + behaviour of the self-hosted backend (worker/hsApi.ts) — the same
// guarantees the Supabase RLS tests check, against an in-memory database.
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { handleApi } from '../worker/hsApi'
import { nodeEnv } from '../worker/dev/nodeEnv'

const { db, bucket } = nodeEnv(':memory:', mkdtempSync(path.join(tmpdir(), 'hs-r2-')))
const env = { DB: db, STORAGE: bucket }
const ORIGIN = 'https://hybridstrength.test'
const PASS = 'senha-forte-123'

interface Client { cookie: string; id: string }
async function req(path: string, opts: { c?: Client; body?: unknown; method?: string; headers?: Record<string, string>; raw?: BodyInit } = {}) {
  const headers: Record<string, string> = { ...(opts.c ? { cookie: opts.c.cookie } : {}), ...(opts.headers ?? {}) }
  const method = opts.method ?? (opts.body !== undefined || opts.raw ? 'POST' : 'GET')
  if (method === 'POST' && !('x-hs' in headers)) headers['x-hs'] = '1'
  if (opts.body !== undefined) headers['content-type'] = 'application/json'
  const res = (await handleApi(new Request(ORIGIN + '/api/' + path, { method, headers, body: opts.raw ?? (opts.body !== undefined ? JSON.stringify(opts.body) : undefined) }), env))!
  return res
}
async function rpc(c: Client | undefined, name: string, ...args: unknown[]) {
  const r = await req(`rpc/${name}`, { c, body: { args } })
  const j = await r.json() as { data?: any; error?: string }
  return { status: r.status, data: j.data, error: j.error }
}
async function signUp(email: string, extra: Record<string, string> = {}): Promise<Client> {
  const r = await req('auth/signup', { body: { email, password: PASS, full_name: email.split('@')[0], ...extra } })
  expect(r.status).toBe(200)
  const cookie = r.headers.get('set-cookie')!.split(';')[0]
  return { cookie, id: ((await r.json()) as { user: { id: string } }).user.id }
}

let coach: Client, other: Client, athlete: Client, stranger: Client, code = ''

beforeAll(async () => {
  coach = await signUp('coach@test.dev') // first account of a fresh install → coach
  code = (await rpc(coach, 'getInviteCode')).data
  athlete = await signUp('cliente@test.dev', { invite: code })
  // a client without coach (e.g. the coach removed the link): sign up with the invite, then unlink
  stranger = await signUp('stranger@test.dev', { invite: code })
  await db.prepare('UPDATE athlete_profiles SET coach_id = NULL WHERE id = ?').bind(stranger.id).run()
})

describe('auth', () => {
  it('first account is the coach; later accounts are athletes; roles cannot be chosen', async () => {
    expect((await rpc(coach, 'getMyProfile')).data.role).toBe('coach')
    expect((await rpc(athlete, 'getMyProfile')).data.role).toBe('athlete')
    const sneaky = await req('auth/signup', { body: { email: 'x@test.dev', password: PASS, role: 'coach', invite: code } })
    const c = { cookie: sneaky.headers.get('set-cookie')!.split(';')[0], id: '' }
    expect((await rpc(c, 'getMyProfile')).data.role).toBe('athlete')
  })
  it('passwords are hashed; wrong password and duplicates are refused', async () => {
    const row = await db.prepare('SELECT pass_hash FROM users WHERE email = ?').bind('coach@test.dev').first<{ pass_hash: string }>()
    expect(row!.pass_hash).toMatch(/^pbkdf2\$/)
    expect(row!.pass_hash).not.toContain(PASS)
    expect((await req('auth/login', { body: { email: 'coach@test.dev', password: 'errada-123' } })).status).toBe(400)
    expect((await req('auth/login', { body: { email: 'COACH@test.dev', password: PASS } })).status).toBe(200)
    const dup = await req('auth/signup', { body: { email: 'coach@test.dev', password: PASS } })
    expect(((await dup.json()) as { error: string }).error).toMatch(/already registered/)
    expect((await req('auth/signup', { body: { email: 'short@test.dev', password: '123' } })).status).toBe(400)
  })
  it('brute force is throttled', async () => {
    await signUp('victim@test.dev', { invite: code })
    for (let i = 0; i < 10; i++) await req('auth/login', { body: { email: 'victim@test.dev', password: 'nope-nope' } })
    expect((await req('auth/login', { body: { email: 'victim@test.dev', password: PASS } })).status).toBe(429)
  })
  it('no session → 401; forged cookie → 401; logout kills the session', async () => {
    expect((await rpc(undefined, 'getMyProfile')).status).toBe(401)
    expect((await rpc({ cookie: 'hs_session=' + 'a'.repeat(64), id: '' }, 'getMyProfile')).status).toBe(401)
    const r = await req('auth/login', { body: { email: 'stranger@test.dev', password: PASS } })
    const c = { cookie: r.headers.get('set-cookie')!.split(';')[0], id: '' }
    expect(r.headers.get('set-cookie')).toMatch(/HttpOnly; Secure; SameSite=Lax/)
    expect((await rpc(c, 'getMyProfile')).status).toBe(200)
    await req('auth/logout', { c, body: {} })
    expect((await rpc(c, 'getMyProfile')).status).toBe(401)
  })
  it('CSRF: POST without the custom header or from another origin is refused', async () => {
    expect((await req('rpc/getMyProfile', { c: athlete, body: { args: [] }, headers: { 'x-hs': '' } })).status).toBe(403)
    expect((await req('rpc/getMyProfile', { c: athlete, body: { args: [] }, headers: { origin: 'https://evil.example' } })).status).toBe(403)
  })
})

describe('isolation', () => {
  it('athlete reads only her data; coach reads only linked athletes', async () => {
    expect((await rpc(athlete, 'loadAthleteData', athlete.id)).status).toBe(200)
    expect((await rpc(stranger, 'loadAthleteData', athlete.id)).status).toBe(403)
    expect((await rpc(athlete, 'loadAthleteData', stranger.id)).status).toBe(403)
    expect((await rpc(coach, 'loadAthleteData', athlete.id)).status).toBe(200)
    expect((await rpc(coach, 'loadAthleteData', stranger.id)).status).toBe(403)
    const list = (await rpc(coach, 'listMyAthletes')).data as { athlete: { id: string } }[]
    expect(list.map((x) => x.athlete.id)).toContain(athlete.id)
    expect(list.map((x) => x.athlete.id)).not.toContain(stranger.id)
    expect((await rpc(athlete, 'listMyAthletes')).data).toEqual([])
  })
  it('a second coach (promoted) cannot see another coach’s clients', async () => {
    other = await signUp('coach2@test.dev', { invite: code })
    await db.prepare('DELETE FROM athlete_profiles WHERE id = ?').bind(other.id).run()
    await db.prepare("UPDATE profiles SET role = 'coach' WHERE id = ?").bind(other.id).run()
    expect((await rpc(other, 'loadAthleteData', athlete.id)).status).toBe(403)
    expect((await rpc(other, 'listMyAthletes')).data).toEqual([])
    expect((await rpc(other, 'sendMessage', athlete.id, 'coach', 'oi')).status).toBe(403)
  })
  it('workout data: only the athlete writes; coach reads', async () => {
    const d = (await rpc(athlete, 'loadAthleteData', athlete.id)).data
    const day = d.days[0], pe = d.programExercises.find((x: { day_id: string }) => x.day_id === day.id)
    expect((await rpc(coach, 'startSession', { athleteId: athlete.id, programId: d.program.id, dayId: day.id, week: 1 })).status).toBe(403)
    expect((await rpc(stranger, 'startSession', { athleteId: athlete.id, programId: d.program.id, dayId: day.id, week: 1 })).status).toBe(403)
    const s = (await rpc(athlete, 'startSession', { athleteId: athlete.id, programId: d.program.id, dayId: day.id, week: 1 })).data
    const set = { session_id: s.id, athlete_id: athlete.id, program_exercise_id: pe.id, exercise_id: pe.exercise_id, set_number: 1, weight_kg: 60, reps: 12, completed: true }
    expect((await rpc(athlete, 'upsertSet', set)).data).toMatchObject({ weight_kg: 60, completed: true })
    expect((await rpc(athlete, 'upsertSet', { ...set, weight_kg: 62.5 })).data).toMatchObject({ weight_kg: 62.5 })
    expect((await rpc(stranger, 'upsertSet', { ...set, athlete_id: stranger.id })).status).toBe(403)
    expect((await rpc(coach, 'upsertSet', set)).status).toBe(403)
    expect((await rpc(athlete, 'upsertSet', { ...set, weight_kg: 9999 })).status).toBe(400)
    const after = (await rpc(coach, 'loadAthleteData', athlete.id)).data
    expect(after.sets).toHaveLength(1)
    expect((await rpc(stranger, 'deleteSession', s.id)).status).toBe(403)
    expect((await rpc(athlete, 'deleteSession', s.id)).status).toBe(200)
  })
  it('plan: coach edits; athlete can only swap/add her own; others refused', async () => {
    const d = (await rpc(athlete, 'loadAthleteData', athlete.id)).data
    const pe = d.programExercises.find((x: { exercise_id: string }) => x.exercise_id === 'leg-press')
    expect((await rpc(athlete, 'updateProgramExercise', pe.id, { sets: 9 })).status).toBe(403)
    expect((await rpc(other, 'updateProgramExercise', pe.id, { sets: 9 })).status).toBe(403)
    expect((await rpc(coach, 'updateProgramExercise', pe.id, { sets: 4 })).data.sets).toBe(4)
    const sw = await rpc(athlete, 'athleteSwapExercise', pe.id, 'hack-squat')
    expect(sw.data).toMatchObject({ exercise_id: 'hack-squat', athlete_change: 'swapped', original_exercise_id: 'leg-press' })
    expect((await rpc(athlete, 'athleteSwapExercise', pe.id, 'leg-press')).data).toMatchObject({ athlete_change: null, original_exercise_id: null })
    expect((await rpc(athlete, 'athleteSwapExercise', pe.id, 'not-an-exercise')).status).toBe(400)
    expect((await rpc(stranger, 'athleteSwapExercise', pe.id, 'hack-squat')).status).toBe(403)
    const add = await rpc(athlete, 'athleteAddExercise', pe.day_id, 'monster-walk')
    expect(add.data).toMatchObject({ athlete_change: 'added', sets: 3 })
    await rpc(athlete, 'athleteRemoveAddedExercise', pe.id) // a coach exercise: nothing happens
    expect((await rpc(athlete, 'loadAthleteData', athlete.id)).data.programExercises.some((x: { id: string }) => x.id === pe.id)).toBe(true)
    await rpc(athlete, 'athleteRemoveAddedExercise', add.data.id)
    expect((await rpc(athlete, 'loadAthleteData', athlete.id)).data.programExercises.some((x: { id: string }) => x.id === add.data.id)).toBe(false)
  })
})

describe('chat, board, water, notes', () => {
  it('chat between coach and client only; spoofing refused; receiver marks read', async () => {
    expect((await rpc(athlete, 'sendMessage', athlete.id, 'athlete', 'Oi treinador!')).status).toBe(200)
    expect((await rpc(athlete, 'sendMessage', athlete.id, 'coach', 'fake')).status).toBe(403)
    expect((await rpc(stranger, 'sendMessage', athlete.id, 'athlete', 'x')).status).toBe(403)
    const m = (await rpc(coach, 'sendMessage', athlete.id, 'coach', 'Bora treinar')).data
    expect((await rpc(stranger, 'listMessages', athlete.id)).status).toBe(403)
    await rpc(coach, 'markMessagesRead', athlete.id, 'coach', [{ id: m.id }]) // own message: unchanged
    expect((await rpc(athlete, 'listMessages', athlete.id)).data.find((x: { id: string }) => x.id === m.id).read_at).toBeNull()
    await rpc(athlete, 'markMessagesRead', athlete.id, 'athlete', [{ id: m.id }])
    expect((await rpc(coach, 'listMessages', athlete.id)).data.find((x: { id: string }) => x.id === m.id).read_at).not.toBeNull()
  })
  it('board: coach posts; own clients read; others do not; athletes cannot post', async () => {
    expect((await rpc(coach, 'addAnnouncement', { title: 'Feriado', body: 'Treino na quinta', pinned: true })).status).toBe(200)
    expect((await rpc(athlete, 'listAnnouncements')).data.map((x: { title: string }) => x.title)).toContain('Feriado')
    expect((await rpc(stranger, 'listAnnouncements')).data).toEqual([])
    expect((await rpc(other, 'listAnnouncements')).data).toEqual([])
    expect((await rpc(athlete, 'addAnnouncement', { title: 'hack', body: '', pinned: false })).status).toBe(403)
  })
  it('water: athlete upserts her day; coach reads; nobody else writes', async () => {
    expect((await rpc(athlete, 'setWater', athlete.id, '2026-11-30', 750)).data.ml).toBe(750)
    expect((await rpc(athlete, 'setWater', athlete.id, '2026-11-30', 1250)).data.ml).toBe(1250)
    expect((await rpc(coach, 'loadAthleteData', athlete.id)).data.water.map((w: { ml: number }) => w.ml)).toEqual([1250])
    expect((await rpc(coach, 'setWater', athlete.id, '2026-12-01', 100)).status).toBe(403)
  })
  it('notes: only the athlete’s coach writes them', async () => {
    expect((await rpc(coach, 'addCoachNote', { athlete_id: athlete.id, coach_id: coach.id, week_number: 1, body: 'Ótimo!' })).status).toBe(200)
    expect((await rpc(other, 'addCoachNote', { athlete_id: athlete.id, coach_id: other.id, week_number: 1, body: 'x' })).status).toBe(403)
    expect((await rpc(athlete, 'addCoachNote', { athlete_id: athlete.id, coach_id: athlete.id, week_number: 1, body: 'x' })).status).toBe(403)
  })
})

describe('invites and passwords', () => {
  it('join with a code; cannot be stolen; reset invalidates old links', async () => {
    expect((await rpc(stranger, 'joinCoach', 'nope')).data).toBe(false)
    expect((await rpc(stranger, 'joinCoach', code)).data).toBe(true)
    const otherCode = (await rpc(other, 'getInviteCode')).data
    expect((await rpc(stranger, 'joinCoach', otherCode)).data).toBe(false)
    expect((await rpc(athlete, 'getInviteCode')).status).toBe(400)
    const fresh = (await rpc(coach, 'resetInviteCode')).data
    expect(fresh).not.toBe(code)
    const late = await req('auth/signup', { body: { email: 'late@test.dev', password: PASS, invite: code } })
    expect(late.status).toBe(400)
    expect(((await late.json()) as { error: string }).error).toBe('INVITE_REQUIRED')
  })
  it('temporary password: only the client’s coach; old sessions end; client must change it', async () => {
    expect((await rpc(other, 'coachResetPassword', athlete.id)).status).toBe(403)
    expect((await rpc(athlete, 'coachResetPassword', stranger.id)).status).toBe(403)
    const pw = (await rpc(coach, 'coachResetPassword', athlete.id)).data as string
    expect((await rpc(athlete, 'getMyProfile')).status).toBe(401)
    const r = await req('auth/login', { body: { email: 'cliente@test.dev', password: pw } })
    expect(((await r.json()) as { user: { must_change: boolean } }).user.must_change).toBe(true)
    const c = { cookie: r.headers.get('set-cookie')!.split(';')[0], id: athlete.id }
    expect((await req('auth/password', { c, body: { password: 'nova-senha-789' } })).status).toBe(200)
    athlete = c
    const s = await (await req('auth/session', { c })).json() as { user: { must_change: boolean } }
    expect(s.user.must_change).toBe(false)
  })
})

describe('photos', () => {
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1, 2, 3])
  async function upload(c: Client, bytes: Uint8Array, type = 'image/jpeg') {
    const form = new FormData()
    form.append('file', new File([bytes], 'p.jpg', { type }))
    const r = await req('photo', { c, raw: form })
    return { status: r.status, path: ((await r.json()) as { data?: string }).data }
  }
  it('private: owner and her coach can read; nobody else; fake images refused', async () => {
    const up = await upload(athlete, jpeg)
    expect(up.status).toBe(200)
    expect(up.path).toMatch(new RegExp(`^${athlete.id}/`))
    expect((await req(`photo?path=${encodeURIComponent(up.path!)}`, { c: athlete })).status).toBe(200)
    expect((await req(`photo?path=${encodeURIComponent(up.path!)}`, { c: coach })).status).toBe(200)
    expect((await req(`photo?path=${encodeURIComponent(up.path!)}`, { c: other })).status).toBe(403)
    expect((await req(`photo?path=${encodeURIComponent(up.path!)}`)).status).toBe(401)
    expect((await req(`photo?path=${encodeURIComponent('../../etc/passwd')}`, { c: athlete })).status).toBe(400)
    expect((await upload(athlete, new TextEncoder().encode('<script>alert(1)</script>'))).status).toBe(400)
    expect((await upload(athlete, jpeg, 'text/html')).status).toBe(400)
    // a measurement cannot point to someone else's photo
    const steal = await rpc(stranger, 'addMeasurement', { athlete_id: stranger.id, measured_on: '2026-11-30', weight_kg: 60, photo_path: up.path })
    expect(steal.status).toBe(400)
    const ok = await rpc(athlete, 'addMeasurement', { athlete_id: athlete.id, measured_on: '2026-11-30', weight_kg: 63.1, photo_path: up.path })
    expect(ok.status).toBe(200)
    expect((await rpc(stranger, 'deleteMeasurement', { id: ok.data.id })).status).toBe(403)
  })
})

describe('program templates', () => {
  it('coach sets the default; new clients from the link get it', async () => {
    expect((await rpc(coach, 'getDefaultTemplate')).data).toBe('glutes')
    expect((await rpc(athlete, 'setDefaultTemplate', 'home')).status).toBe(403)
    expect((await rpc(coach, 'setDefaultTemplate', 'nope')).status).toBe(400)
    expect((await rpc(coach, 'setDefaultTemplate', 'hypertrophy')).data).toBe('hypertrophy')
    const fresh = (await rpc(coach, 'resetInviteCode')).data
    const n = await signUp('hipertrofia@test.dev', { invite: fresh })
    const d = (await rpc(n, 'loadAthleteData', n.id)).data
    expect(d.program.name).toBe('Hipertrofia Geral · 8 semanas')
    expect(d.days.map((x: { name: string }) => x.name)).toEqual(['Superiores', 'Inferiores', 'Corpo Inteiro'])
    expect(d.programExercises.some((x: { exercise_id: string }) => x.exercise_id === 'barbell-bench-press-medium-grip')).toBe(true)
    expect(d.phases).toHaveLength(4)
  })
  it('coach applies a template; switching later archives the old plan; refused during a workout and for others', async () => {
    const fresh = (await rpc(coach, 'getInviteCode')).data
    const n = await signUp('casa@test.dev', { invite: fresh })
    expect((await rpc(other, 'applyProgramTemplate', n.id, 'home')).status).toBe(403)
    expect((await rpc(n, 'applyProgramTemplate', n.id, 'home')).status).toBe(403)
    expect((await rpc(coach, 'applyProgramTemplate', n.id, 'home')).status).toBe(200)
    const d = (await rpc(n, 'loadAthleteData', n.id)).data
    expect(d.program.name).toBe('Em Casa · 8 semanas')
    expect(d.days.map((x: { name: string }) => x.name)).toEqual(['Casa A', 'Casa B', 'Casa C'])
    // only one program row remains for this client
    const c = await db.prepare('SELECT count(*) AS n FROM programs WHERE athlete_id = ?').bind(n.id).first<{ n: number }>()
    expect(Number(c!.n)).toBe(1)
    // while a workout is in progress the switch is refused
    const sess = (await rpc(n, 'startSession', { athleteId: n.id, programId: d.program.id, dayId: d.days[0].id, week: 1 })).data
    const r = await rpc(coach, 'applyProgramTemplate', n.id, 'strength')
    expect(r.status).toBe(400)
    expect(r.error).toBe('PROGRAM_IN_PROGRESS')
    // after the workout is finished, the old plan is archived (history kept) and the new one starts
    await rpc(n, 'updateSession', sess.id, { status: 'completed', completed_at: new Date().toISOString() })
    expect((await rpc(coach, 'applyProgramTemplate', n.id, 'strength')).status).toBe(200)
    const after = (await rpc(n, 'loadAthleteData', n.id)).data
    expect(after.program.name).toBe('Força Base · 8 semanas')
    expect(after.days.map((x: { name: string }) => x.name)).toEqual(['Força A', 'Força B', 'Força C'])
    // Força Base: 8 exercises every day, in the template's order, all copied to the client
    const { templates } = await import('../src/data/programTemplates.json')
    const tpl = templates.find((t: { id: string }) => t.id === 'strength')!
    for (const day of after.days) {
      const got = after.programExercises.filter((p: { day_id: string }) => p.day_id === day.id)
        .sort((a: { position: number }, b: { position: number }) => a.position - b.position).map((p: { exercise_id: string }) => p.exercise_id)
      expect(got).toHaveLength(8)
      expect(got).toEqual(tpl.days.find((x: { name: string }) => x.name === day.name)!.exercises.map((e: { slug: string }) => e.slug))
    }
    expect(after.sessions.map((x: { id: string }) => x.id)).toContain(sess.id)
    expect(after.archivedDays.map((x: { id: string }) => x.id)).toContain(d.days[0].id)
    expect(after.archivedProgramExercises.length).toBeGreaterThan(0)
    const progs = await db.prepare('SELECT count(*) AS n, sum(active) AS a FROM programs WHERE athlete_id = ?').bind(n.id).first<{ n: number; a: number }>()
    expect([Number(progs!.n), Number(progs!.a)]).toEqual([2, 1])
  })
  it('12-week templates create a 12-week program with a deload week', async () => {
    const fresh = (await rpc(coach, 'getInviteCode')).data
    const n = await signUp('doze@test.dev', { invite: fresh })
    expect((await rpc(coach, 'applyProgramTemplate', n.id, 'hypertrophy_12')).status).toBe(200)
    const d = (await rpc(n, 'loadAthleteData', n.id)).data
    expect(d.program).toMatchObject({ name: 'Hipertrofia 12 Semanas', weeks: 12 })
    expect(d.days).toHaveLength(4)
    expect(d.phases.map((p: { week_to: number }) => p.week_to)).toEqual([3, 6, 9, 11, 12])
    for (const t of ['fat_loss_12', 'home_12', 'outdoor_12']) expect((await rpc(coach, 'applyProgramTemplate', n.id, t)).status).toBe(200)
    expect((await rpc(n, 'loadAthleteData', n.id)).data.program).toMatchObject({ name: 'Outdoor 12 Semanas', weeks: 12 })
  })
  it('every template only uses exercises from the library', async () => {
    const { templates } = await import('../src/data/programTemplates.json')
    const ids = new Set((await import('../src/data/exercises.json')).default.map((e: { id: string }) => e.id))
    for (const t of templates) for (const day of t.days) for (const e of day.exercises) expect(ids.has(e.slug), `${t.id}/${e.slug}`).toBe(true)
    const worker = (await import('../worker/programTemplates.json')).default
    expect(worker).toEqual((await import('../src/data/programTemplates.json')).default)
  })
})

describe('coach exercise videos', () => {
  const mp4 = new Uint8Array(2000).map((_, i) => i % 251)
  async function upload(c: Client, ex: string, type = 'video/mp4', body: Uint8Array = mp4) {
    const r = await req(`video?exercise=${ex}&title=Minha%20execu%C3%A7%C3%A3o`, { c, raw: body, headers: { 'content-type': type, 'content-length': String(body.length) } })
    return { status: r.status, data: ((await r.json()) as { data?: { id: string; url: string; title: string } }).data }
  }
  it('coach uploads; own clients stream it (with ranges); other people cannot', async () => {
    const up = await upload(coach, 'leg-press')
    expect(up.status).toBe(200)
    expect(up.data!.title).toBe('Minha execução')
    const list = (await rpc(athlete, 'listExerciseVideos', 'leg-press')).data
    expect(list).toHaveLength(1)
    const url = list[0].url.replace('/api/', '')
    const full = await req(url, { c: athlete })
    expect(full.status).toBe(200)
    expect(full.headers.get('accept-ranges')).toBe('bytes')
    expect(new Uint8Array(await full.arrayBuffer())).toEqual(mp4)
    const part = await req(url, { c: athlete, headers: { range: 'bytes=100-199' } })
    expect(part.status).toBe(206)
    expect(part.headers.get('content-range')).toBe('bytes 100-199/2000')
    expect(new Uint8Array(await part.arrayBuffer())).toEqual(mp4.slice(100, 200))
    expect((await req(url, { c: other })).status).toBe(403)
    expect((await req(url)).status).toBe(401)
    expect((await rpc(other, 'listExerciseVideos', 'leg-press')).data).toEqual([])
  })
  it('only coaches upload; only video types; unknown exercise refused', async () => {
    expect((await upload(athlete, 'leg-press')).status).toBe(403)
    expect((await upload(coach, 'leg-press', 'text/html')).status).toBe(400)
    expect((await upload(coach, 'not-an-exercise')).status).toBe(400)
  })
  it('YouTube links: accepted formats, bad links refused, delete only by the owner', async () => {
    for (const l of ['https://youtu.be/dQw4w9WgXcQ', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=1', 'youtube.com/shorts/dQw4w9WgXcQ', 'https://m.youtube.com/watch?v=dQw4w9WgXcQ']) {
      const r = await rpc(coach, 'addYoutubeVideo', 'hip-thrust', l, '')
      expect(r.status, l).toBe(200)
      expect(r.data.url).toBe('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ')
    }
    for (const l of ['https://evil.com/watch?v=dQw4w9WgXcQ', 'javascript:alert(1)', 'https://youtube.com/watch?v=short']) {
      expect((await rpc(coach, 'addYoutubeVideo', 'hip-thrust', l, '')).status, l).toBe(400)
    }
    expect((await rpc(athlete, 'addYoutubeVideo', 'hip-thrust', 'https://youtu.be/dQw4w9WgXcQ', '')).status).toBe(403)
    const vids = (await rpc(athlete, 'listExerciseVideos', null)).data as { id: string; exercise_id: string }[]
    expect(vids.filter((v) => v.exercise_id === 'hip-thrust')).toHaveLength(4)
    expect((await rpc(other, 'deleteExerciseVideo', vids[0].id)).status).toBe(403)
    expect((await rpc(athlete, 'deleteExerciseVideo', vids[0].id)).status).toBe(403)
    expect((await rpc(coach, 'deleteExerciseVideo', vids[0].id)).status).toBe(200)
    expect((await rpc(athlete, 'listExerciseVideos', null)).data).toHaveLength(4)
  })
})

describe('weekly check-in and client overview', () => {
  it('chest and arm circumferences are stored and validated', async () => {
    const r = await rpc(athlete, 'addMeasurement', { athlete_id: athlete.id, measured_on: '2026-12-01', weight_kg: 63, waist_cm: 70, chest_cm: 92.5, arm_cm: 28 })
    expect(r.data).toMatchObject({ chest_cm: 92.5, arm_cm: 28 })
    expect((await rpc(athlete, 'addMeasurement', { athlete_id: athlete.id, measured_on: '2026-12-01', arm_cm: 500 })).status).toBe(400)
    const m = (await rpc(coach, 'loadAthleteData', athlete.id)).data.measurements.find((x: { id: string }) => x.id === r.data.id)
    expect(m).toMatchObject({ chest_cm: 92.5, arm_cm: 28 })
  })
  it('coach sees the e-mail and sign-up date of own clients only; can edit their profile', async () => {
    const o = (await rpc(coach, 'getClientOverview', athlete.id)).data
    expect(o.email).toBe('cliente@test.dev')
    expect(o.joined_at).toMatch(/^\d{4}-/)
    expect((await rpc(other, 'getClientOverview', athlete.id)).status).toBe(403)
    expect((await rpc(athlete, 'getClientOverview', athlete.id)).status).toBe(403)
    expect((await rpc(coach, 'updateAthleteProfile', athlete.id, { injuries: 'Joelho direito', goal_type: 'gain_muscle' })).status).toBe(200)
    expect((await rpc(athlete, 'getAthleteProfile', athlete.id)).data).toMatchObject({ injuries: 'Joelho direito', goal_type: 'gain_muscle' })
    expect((await rpc(other, 'updateAthleteProfile', athlete.id, { injuries: 'x' })).status).toBe(403)
  })
})

describe('initial questionnaire (API)', () => {
  const answers = {
    version: 1, age: 31, height_cm: 172, weight_kg: 78.5, activity: 'light', sleep_hours: 7, stress: 2,
    heart: 'no', chest_pain: 'no', dizziness: 'no', chronic: 'no', chronic_detail: '', medication: 'yes', medication_detail: 'Losartana', injuries: 'yes',
    injury_areas: ['knee', 'lower_back'], injury_detail: 'Cirurgia LCA 2021', surgery: 'yes', surgery_detail: 'LCA 2021', pregnancy: 'no', doctor_restriction: 'no', smoker: 'no',
    experience: '6to24m', days_per_week: 4, session_minutes: 60, place: 'gym', equipment: [], likes: '', dislikes: 'burpee', other_sports: 'corrida',
    goal_type: 'gain_muscle', goal_1m: 'Treinar 4x sem faltar', goal_3m: 'Ganhar 2 kg de massa', motivation: 8, meals_per_day: 4, water_liters: 2, diet_notes: '', notes: '',
  }
  it('client saves; profile is filled in; first weight logged; coach reads; others cannot', async () => {
    const fresh = (await rpc(coach, 'getInviteCode')).data
    const n = await signUp('anamnese@test.dev', { invite: fresh })
    expect((await rpc(n, 'getIntake', n.id)).data).toBeNull()
    expect((await rpc(n, 'saveIntake', answers)).status).toBe(200)
    const p = (await rpc(n, 'getAthleteProfile', n.id)).data
    expect(p).toMatchObject({ age: 31, height_cm: 172, goal_type: 'gain_muscle', training_level: 'Intermediário (6 meses a 2 anos)', goal: 'Ganhar 2 kg de massa' })
    expect(p.injuries).toBe('joelho, lombar — Cirurgia LCA 2021')
    const d = (await rpc(n, 'loadAthleteData', n.id)).data
    expect(d.measurements.map((m: { weight_kg: number }) => m.weight_kg)).toEqual([78.5])
    const c = (await rpc(coach, 'getIntake', n.id)).data
    expect(c.answers.goal_3m).toBe('Ganhar 2 kg de massa')
    expect((await rpc(other, 'getIntake', n.id)).status).toBe(403)
    expect((await rpc(stranger, 'getIntake', n.id)).status).toBe(403)
    expect((await rpc(coach, 'saveIntake', answers)).status).toBe(403)
    // editing later updates answers but does not add another weight entry
    expect((await rpc(n, 'saveIntake', { ...answers, weight_kg: 77, goal_1m: 'Novo' })).status).toBe(200)
    expect((await rpc(n, 'getIntake', n.id)).data.answers.goal_1m).toBe('Novo')
    expect((await rpc(n, 'loadAthleteData', n.id)).data.measurements).toHaveLength(1)
  })
  it('rejects invalid core answers', async () => {
    expect((await rpc(athlete, 'saveIntake', { ...answers, age: 5 })).status).toBe(400)
    expect((await rpc(athlete, 'saveIntake', { ...answers, experience: 'expert' })).status).toBe(400)
    expect((await rpc(athlete, 'saveIntake', { ...answers, notes: 'x'.repeat(25000) })).status).toBe(400)
  })
})

describe('personal invites, general link switch, pause and delete', () => {
  it('sign-up without a valid invite is refused (only the very first account needs none)', async () => {
    const r = await req('auth/signup', { body: { email: 'semconvite@test.dev', password: PASS } })
    expect(r.status).toBe(400)
    expect(((await r.json()) as { error: string }).error).toBe('INVITE_REQUIRED')
    expect((await req('auth/signup', { body: { email: 'semconvite2@test.dev', password: PASS, invite: 'ffffffffff' } })).status).toBe(400)
  })
  it('a personal invite works exactly once and shows the invitee name', async () => {
    const inv = (await rpc(coach, 'createInvite', 'Maria Souza')).data
    expect(inv.code).toMatch(/^[0-9a-f]{16}$/)
    expect((await rpc(athlete, 'createInvite', 'x')).status).toBe(403)
    const info = await (await req(`invite?code=${inv.code}`)).json()
    expect(info).toMatchObject({ valid: true, personal: true, name: 'Maria Souza' })
    const maria = await signUp('maria@test.dev', { invite: inv.code })
    expect((await rpc(coach, 'loadAthleteData', maria.id)).status).toBe(200)
    // second use (another e-mail) is refused
    const again = await req('auth/signup', { body: { email: 'maria2@test.dev', password: PASS, invite: inv.code } })
    expect(((await again.json()) as { error: string }).error).toBe('INVITE_USED')
    expect(await (await req(`invite?code=${inv.code}`)).json()).toMatchObject({ valid: false, used: true })
    const list = (await rpc(coach, 'listInvites')).data as { code: string; used_by_name: string }[]
    expect(list.find((x) => x.code === inv.code)!.used_by_name).toBe('maria')
    // other coaches don't see / can't revoke it
    expect((await rpc(other, 'listInvites')).data.some((x: { code: string }) => x.code === inv.code)).toBe(false)
  })
  it('an unused personal invite can be revoked', async () => {
    const inv = (await rpc(coach, 'createInvite', 'Joana')).data
    await rpc(other, 'revokeInvite', inv.code)
    expect((await rpc(coach, 'listInvites')).data.some((x: { code: string }) => x.code === inv.code)).toBe(true)
    await rpc(coach, 'revokeInvite', inv.code)
    expect((await rpc(coach, 'listInvites')).data.some((x: { code: string }) => x.code === inv.code)).toBe(false)
    expect((await req('auth/signup', { body: { email: 'joana@test.dev', password: PASS, invite: inv.code } })).status).toBe(400)
  })
  it('the general link can be switched off and on', async () => {
    const g = (await rpc(coach, 'getGeneralLink')).data
    expect(g.enabled).toBe(true)
    expect((await rpc(coach, 'setGeneralLink', false)).data).toBe(false)
    const r = await req('auth/signup', { body: { email: 'geral@test.dev', password: PASS, invite: g.code } })
    expect(((await r.json()) as { error: string }).error).toBe('INVITE_REQUIRED')
    expect((await (await req(`invite?code=${g.code}`)).json()).valid).toBe(false)
    await rpc(coach, 'setGeneralLink', true)
    expect((await req('auth/signup', { body: { email: 'geral@test.dev', password: PASS, invite: g.code } })).status).toBe(200)
  })
  it('paused client cannot use the app until reactivated; only their coach can pause', async () => {
    const g = (await rpc(coach, 'getGeneralLink')).data
    const z = await signUp('pausa@test.dev', { invite: g.code })
    expect((await rpc(other, 'setClientFrozen', z.id, true)).status).toBe(403)
    expect((await rpc(coach, 'setClientFrozen', z.id, true)).status).toBe(200)
    expect((await rpc(z, 'getMyProfile')).data.frozen).toBe(true)
    const blocked = await rpc(z, 'loadAthleteData', z.id)
    expect([blocked.status, blocked.error]).toEqual([403, 'ACCOUNT_FROZEN'])
    expect((await rpc(coach, 'listMyAthletes')).data.find((x: { athlete: { id: string } }) => x.athlete.id === z.id).athlete.frozen_at).toBeTruthy()
    await rpc(coach, 'setClientFrozen', z.id, false)
    expect((await rpc(z, 'loadAthleteData', z.id)).status).toBe(200)
  })
  it('deleting a client removes the account and all data; only their coach can', async () => {
    const g = (await rpc(coach, 'getGeneralLink')).data
    const dup = await signUp('duplicado@test.dev', { invite: g.code })
    await rpc(dup, 'sendMessage', dup.id, 'athlete', 'oi')
    await rpc(dup, 'setWater', dup.id, '2026-12-01', 500)
    expect((await rpc(other, 'deleteClient', dup.id)).status).toBe(403)
    expect((await rpc(athlete, 'deleteClient', dup.id)).status).toBe(403)
    expect((await rpc(coach, 'deleteClient', dup.id)).status).toBe(200)
    for (const t of ['users', 'profiles', 'athlete_profiles']) {
      expect((await db.prepare(`SELECT count(*) AS n FROM ${t} WHERE id = ?`).bind(dup.id).first<{ n: number }>())!.n, t).toBe(0)
    }
    for (const t of ['programs', 'messages', 'water_logs']) {
      expect((await db.prepare(`SELECT count(*) AS n FROM ${t} WHERE athlete_id = ?`).bind(dup.id).first<{ n: number }>())!.n, t).toBe(0)
    }
    expect((await rpc(dup, 'getMyProfile')).status).toBe(401)
    expect((await req('auth/login', { body: { email: 'duplicado@test.dev', password: PASS } })).status).toBe(400)
  })
})

describe('session intensity', () => {
  it('stored when finishing; only valid values; only the athlete', async () => {
    const g = (await rpc(coach, 'getGeneralLink')).data
    const n = await signUp('intensidade@test.dev', { invite: g.code })
    const d = (await rpc(n, 'loadAthleteData', n.id)).data
    const sess = (await rpc(n, 'startSession', { athleteId: n.id, programId: d.program.id, dayId: d.days[0].id, week: 1 })).data
    expect((await rpc(n, 'updateSession', sess.id, { status: 'completed', completed_at: new Date().toISOString(), intensity: 'extreme' })).status).toBe(400)
    expect((await rpc(coach, 'updateSession', sess.id, { intensity: 'hard' })).status).toBe(403)
    const ok = await rpc(n, 'updateSession', sess.id, { status: 'completed', completed_at: new Date().toISOString(), intensity: 'hard' })
    expect(ok.data).toMatchObject({ status: 'completed', intensity: 'hard' })
    expect((await rpc(coach, 'loadAthleteData', n.id)).data.sessions[0].intensity).toBe('hard')
  })
})

describe('menstrual cycle (API)', () => {
  it('client opts in and logs; coach sees it only when shared; others never', async () => {
    const g = (await rpc(coach, 'getGeneralLink')).data
    const n = await signUp('ciclo@test.dev', { invite: g.code })
    expect((await rpc(n, 'getCycle', n.id)).data).toBeNull()
    expect((await rpc(n, 'saveCycleSettings', { tracking: true, cycle_length: 29, period_length: 5, contraception: 'none', share: true })).status).toBe(200)
    expect((await rpc(n, 'logPeriod', '2026-11-05')).data.start_date).toBe('2026-11-05')
    expect((await rpc(n, 'logPeriod', '2099-01-01')).status).toBe(400)
    expect((await rpc(n, 'saveCycleSettings', { tracking: true, cycle_length: 90 })).status).toBe(400)
    const own = (await rpc(n, 'getCycle', n.id)).data
    expect(own.settings).toMatchObject({ tracking: true, cycle_length: 29, share: true })
    expect(own.periods).toHaveLength(1)
    expect((await rpc(coach, 'getCycle', n.id)).data.periods).toHaveLength(1)
    expect((await rpc(other, 'getCycle', n.id)).status).toBe(403)
    expect((await rpc(athlete, 'getCycle', n.id)).status).toBe(403)
    expect((await rpc(coach, 'logPeriod', '2026-11-01')).status).toBe(403)
    // not shared → coach sees nothing
    await rpc(n, 'saveCycleSettings', { ...own.settings, share: false })
    expect((await rpc(coach, 'getCycle', n.id)).data).toBeNull()
    // delete only own entries
    await rpc(athlete, 'deletePeriod', own.periods[0].id)
    expect((await rpc(n, 'getCycle', n.id)).data.periods).toHaveLength(1)
    await rpc(n, 'deletePeriod', own.periods[0].id)
    expect((await rpc(n, 'getCycle', n.id)).data.periods).toHaveLength(0)
  })
})

describe('coach’s own exercises (API)', () => {
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1, 2, 3])
  async function img(c: Client) {
    const form = new FormData()
    form.append('file', new File([jpeg], 'e.jpg', { type: 'image/jpeg' }))
    const r = await req('exercise-image', { c, raw: form })
    return { status: r.status, path: ((await r.json()) as { data?: string }).data }
  }
  const base = {
    name_pt: 'Agachamento com pausa', name_en: '', category: 'gym', equipment: 'Barra', tracking: 'weight', load_increment_kg: 2.5,
    muscles_primary: ['Quadríceps', 'Glúteos'], muscles_secondary: ['Abdômen'], description: 'Desce e segura 2 s.',
    technique: ['Pés na largura do quadril', 'Pausa de 2 s embaixo'], common_mistakes: ['Perder a pausa'],
  }

  it('coach creates with photos; own clients see it and its photos; other coaches do not', async () => {
    const up = await img(coach)
    expect(up.status).toBe(200)
    expect((await img(athlete)).status).toBe(403)
    const created = await rpc(coach, 'saveCustomExercise', null, { ...base, images: [up.path] })
    expect(created.status).toBe(200)
    expect(created.data.id).toMatch(/^c-[0-9a-f-]{36}$/)
    expect(created.data).toMatchObject({ custom: true, name_pt: 'Agachamento com pausa', slug: created.data.id })
    const url = created.data.images[0].replace('/api/', '')
    expect((await req(url, { c: athlete })).status).toBe(200)
    expect((await req(url, { c: other })).status).toBe(403)
    expect((await req(url)).status).toBe(401)
    const mine = (await rpc(athlete, 'listCustomExercises')).data
    expect(mine.exercises.map((e: { id: string }) => e.id)).toContain(created.data.id)
    expect((await rpc(other, 'listCustomExercises')).data.exercises).toEqual([])
    // athletes and other coaches cannot create or edit
    expect((await rpc(athlete, 'saveCustomExercise', null, base)).status).toBe(403)
    expect((await rpc(other, 'saveCustomExercise', created.data.id, base)).status).toBe(403)
    // a photo of another coach cannot be attached
    const theirs = await img(other)
    expect((await rpc(coach, 'saveCustomExercise', null, { ...base, images: [theirs.path] })).status).toBe(400)
    // validation
    expect((await rpc(coach, 'saveCustomExercise', null, { ...base, name_pt: 'x' })).status).toBe(400)
    expect((await rpc(coach, 'saveCustomExercise', null, { ...base, tracking: 'nope' })).status).toBe(400)
    // edit: removing the photo deletes it from storage
    const edited = await rpc(coach, 'saveCustomExercise', created.data.id, { ...base, name_pt: 'Agachamento pausado', images: [] })
    expect(edited.data).toMatchObject({ name_pt: 'Agachamento pausado', images: [] })
    expect((await req(url, { c: coach })).status).toBe(404)
  })

  it('can be used in a plan; deleting a used exercise only hides it; unused ones are deleted', async () => {
    const ex = (await rpc(coach, 'saveCustomExercise', null, base)).data
    const day = (await rpc(coach, 'loadAthleteData', athlete.id)).data.days[0]
    const pe = await rpc(coach, 'addProgramExercise', { day_id: day.id, exercise_id: ex.id, position: 99, sets: 3, reps_min: 8, reps_max: 10, per_side: false, rest_seconds: 90, target_load_kg: null, coach_notes: '' })
    expect(pe.status).toBe(200)
    expect((await rpc(coach, 'deleteCustomExercise', ex.id)).data).toBe('hidden')
    expect((await rpc(athlete, 'listCustomExercises')).data.hidden).toContain(ex.id)
    expect((await rpc(coach, 'setExerciseHidden', ex.id, false)).status).toBe(200)
    await rpc(coach, 'deleteProgramExercise', pe.data.id)
    expect((await rpc(other, 'deleteCustomExercise', ex.id)).status).toBe(403)
    expect((await rpc(coach, 'deleteCustomExercise', ex.id)).data).toBe('deleted')
    expect((await rpc(athlete, 'listCustomExercises')).data.exercises.map((e: { id: string }) => e.id)).not.toContain(ex.id)
  })

  it('coach hides library exercises for own clients only; athletes cannot hide', async () => {
    expect((await rpc(coach, 'setExerciseHidden', 'leg-press', true)).status).toBe(200)
    expect((await rpc(athlete, 'listCustomExercises')).data.hidden).toContain('leg-press')
    expect((await rpc(other, 'listCustomExercises')).data.hidden).not.toContain('leg-press')
    expect((await rpc(athlete, 'setExerciseHidden', 'leg-press', false)).status).toBe(403)
    expect((await rpc(coach, 'setExerciseHidden', 'not-an-exercise', true)).status).toBe(400)
    expect((await rpc(other, 'setExerciseHidden', `c-${crypto.randomUUID()}`, true)).status).toBe(403)
    await rpc(coach, 'setExerciseHidden', 'leg-press', false)
    expect((await rpc(athlete, 'listCustomExercises')).data.hidden).toEqual([])
  })
})

describe('planned load per set and exercise order (API)', () => {
  it('coach saves kg per set; client reads it; bad values refused; clients cannot change it', async () => {
    const d = (await rpc(coach, 'loadAthleteData', athlete.id)).data
    const pe = d.programExercises[0]
    const r = await rpc(coach, 'updateProgramExercise', pe.id, { set_loads: [40, 42.5, null] })
    expect(r.status).toBe(200)
    expect(r.data.set_loads).toEqual([40, 42.5, null])
    const mine = (await rpc(athlete, 'loadAthleteData', athlete.id)).data.programExercises.find((p: { id: string }) => p.id === pe.id)
    expect(mine.set_loads).toEqual([40, 42.5, null])
    expect((await rpc(coach, 'updateProgramExercise', pe.id, { set_loads: [9999] })).status).toBe(400)
    expect((await rpc(coach, 'updateProgramExercise', pe.id, { set_loads: Array(11).fill(10) })).status).toBe(400)
    expect((await rpc(athlete, 'updateProgramExercise', pe.id, { set_loads: [1] })).status).toBe(403)
    // all empty → cleared
    expect((await rpc(coach, 'updateProgramExercise', pe.id, { set_loads: [null, null] })).data.set_loads).toBeNull()
  })

  it('coach reorders a day; the list must be exactly that day’s exercises; others refused', async () => {
    const d = (await rpc(coach, 'loadAthleteData', athlete.id)).data
    const day = d.days[0]
    const ids = d.programExercises.filter((p: { day_id: string }) => p.day_id === day.id).sort((a: { position: number }, b: { position: number }) => a.position - b.position).map((p: { id: string }) => p.id)
    const rev = [...ids].reverse()
    expect((await rpc(coach, 'reorderDay', day.id, rev)).status).toBe(200)
    const after = (await rpc(athlete, 'loadAthleteData', athlete.id)).data.programExercises
      .filter((p: { day_id: string }) => p.day_id === day.id).sort((a: { position: number }, b: { position: number }) => a.position - b.position).map((p: { id: string }) => p.id)
    expect(after).toEqual(rev)
    expect((await rpc(coach, 'reorderDay', day.id, rev.slice(1))).status).toBe(400)
    expect((await rpc(coach, 'reorderDay', day.id, [...rev.slice(1), rev[1]])).status).toBe(400)
    expect((await rpc(athlete, 'reorderDay', day.id, ids)).status).toBe(403)
    expect((await rpc(other, 'reorderDay', day.id, ids)).status).toBe(403)
    await rpc(coach, 'reorderDay', day.id, ids)
  })
})

describe('tick a workout as done (API)', () => {
  it('coach and client can tick/untick; strangers refused; days with logged sets cannot be unticked', async () => {
    const d = (await rpc(coach, 'loadAthleteData', athlete.id)).data
    const done = new Set(d.sessions.filter((s: { status: string; week_number: number }) => s.status === 'completed' && s.week_number === 5).map((s: { program_day_id: string }) => s.program_day_id))
    const days = d.days.filter((x: { id: string }) => !done.has(x.id))
    const [a, b] = days
    expect((await rpc(stranger, 'markDayDone', { athleteId: athlete.id, dayId: a.id, week: 5 })).status).toBe(403)
    expect((await rpc(other, 'markDayDone', { athleteId: athlete.id, dayId: a.id, week: 5 })).status).toBe(403)

    const byCoach = await rpc(coach, 'markDayDone', { athleteId: athlete.id, dayId: a.id, week: 5 })
    expect(byCoach.status).toBe(200)
    expect(byCoach.data).toMatchObject({ status: 'completed', week_number: 5, marked_by: 'coach', athlete_id: athlete.id })
    // idempotent
    expect((await rpc(athlete, 'markDayDone', { athleteId: athlete.id, dayId: a.id, week: 5 })).data.id).toBe(byCoach.data.id)
    const byClient = await rpc(athlete, 'markDayDone', { athleteId: athlete.id, dayId: b.id, week: 5 })
    expect(byClient.data.marked_by).toBe('athlete')
    const seen = (await rpc(athlete, 'loadAthleteData', athlete.id)).data.sessions.map((s: { id: string }) => s.id)
    expect(seen).toEqual(expect.arrayContaining([byCoach.data.id, byClient.data.id]))

    expect((await rpc(stranger, 'unmarkDayDone', byClient.data.id)).status).toBe(403)
    expect((await rpc(coach, 'unmarkDayDone', byClient.data.id)).status).toBe(200)
    expect((await rpc(athlete, 'unmarkDayDone', byCoach.data.id)).status).toBe(200)

    // an in-progress workout with sets: ticking completes it and keeps the sets; unticking is refused
    const s = (await rpc(athlete, 'startSession', { athleteId: athlete.id, programId: d.program.id, dayId: a.id, week: 5 })).data
    const pe = d.programExercises.find((p: { day_id: string }) => p.day_id === a.id)
    await rpc(athlete, 'upsertSet', { session_id: s.id, athlete_id: athlete.id, program_exercise_id: pe.id, exercise_id: pe.exercise_id, set_number: 1, weight_kg: 50, reps: 8, completed: true })
    const t = await rpc(coach, 'markDayDone', { athleteId: athlete.id, dayId: a.id, week: 5 })
    expect(t.data).toMatchObject({ id: s.id, status: 'completed' })
    expect(t.data.marked_by ?? null).toBeNull()
    expect((await rpc(coach, 'unmarkDayDone', s.id)).status).toBe(400)
    const sets = (await rpc(athlete, 'loadAthleteData', athlete.id)).data.sets.filter((r: { session_id: string }) => r.session_id === s.id)
    expect(sets).toHaveLength(1)
  })
})

describe('coach and client see the same plan (API)', () => {
  it('every day has the same exercises, count and order for the coach and for the client, also after edits', async () => {
    const shape = (d: { days: { id: string; name: string; position: number }[]; programExercises: { id: string; day_id: string; exercise_id: string; position: number; sets: number; reps_min: number; reps_max: number; rest_seconds: number }[] }) =>
      [...d.days].sort((a, b) => a.position - b.position).map((day) => ({
        day: day.name,
        ex: d.programExercises.filter((p) => p.day_id === day.id).sort((a, b) => a.position - b.position)
          .map((p) => [p.exercise_id, p.sets, p.reps_min, p.reps_max, p.rest_seconds]),
      }))
    const c0 = (await rpc(coach, 'loadAthleteData', athlete.id)).data
    const a0 = (await rpc(athlete, 'loadAthleteData', athlete.id)).data
    expect(shape(a0)).toEqual(shape(c0))
    // the coach adds 4 more exercises to day 1 (→ 8+) and the client gets all of them, in order
    const day = [...c0.days].sort((a: { position: number }, b: { position: number }) => a.position - b.position)[0]
    const lib = c0.programExercises.filter((p: { day_id: string }) => p.day_id !== day.id).slice(0, 4).map((p: { exercise_id: string }) => ({ id: p.exercise_id }))
    expect(lib).toHaveLength(4)
    const before = c0.programExercises.filter((p: { day_id: string }) => p.day_id === day.id).length
    for (let i = 0; i < lib.length; i++) {
      const r = await rpc(coach, 'addProgramExercise', { day_id: day.id, exercise_id: lib[i].id, position: before + i + 1, sets: 3, reps_min: 8, reps_max: 12, per_side: false, rest_seconds: 90, target_load_kg: null, coach_notes: '' })
      expect([r.status, r.data]).toEqual([200, expect.anything()])
    }
    const c1 = (await rpc(coach, 'loadAthleteData', athlete.id)).data
    const a1 = (await rpc(athlete, 'loadAthleteData', athlete.id)).data
    expect(shape(a1)).toEqual(shape(c1))
    expect(shape(a1)[0].ex).toHaveLength(before + 4)
  })
})

describe('HYBRID standard: 8 exercises per workout (API)', () => {
  type PE = { id: string; day_id: string; exercise_id: string; position: number; sets: number; reps_min: number; reps_max: number }
  const CAT: Record<string, string> = {}
  beforeAll(async () => {
    const { EXERCISE_CATEGORY } = await import('../worker/exerciseIds')
    Object.assign(CAT, EXERCISE_CATEGORY)
  })
  const block = (id: string) => (CAT[id] === 'mobility' ? 'mobility' : CAT[id] === 'cardio' ? 'cardio' : 'main')
  const dayPes = (d: { programExercises: PE[] }, dayId: string) => d.programExercises.filter((p) => p.day_id === dayId).sort((a, b) => a.position - b.position)
  const standard = (pes: PE[]) => pes.length === 8 && block(pes[0].exercise_id) === 'mobility' && block(pes[7].exercise_id) === 'cardio'
    && pes.slice(1, 7).every((p) => block(p.exercise_id) === 'main') && pes[7].sets === 1 && pes[7].reps_min === 15

  it('new clients start with 8 per day: mobility + 6 main + 15 min cardio', async () => {
    const c = await signUp('novo8@test.dev', { invite: (await rpc(coach, 'getInviteCode')).data })
    const d = (await rpc(c, 'loadAthleteData', c.id)).data
    expect(d.days.length).toBeGreaterThan(0)
    for (const day of d.days) expect(standard(dayPes(d, day.id))).toBe(true)
  })

  it('removing a logged exercise keeps its sets in the history; unlogged ones are deleted', async () => {
    const c = await signUp('soft@test.dev', { invite: (await rpc(coach, 'getInviteCode')).data })
    const d = (await rpc(c, 'loadAthleteData', c.id)).data
    const [day] = d.days
    const [p1, p2] = dayPes(d, day.id).slice(1, 3)
    const s = (await rpc(c, 'startSession', { athleteId: c.id, programId: d.program.id, dayId: day.id, week: 1 })).data
    await rpc(c, 'upsertSet', { session_id: s.id, athlete_id: c.id, program_exercise_id: p1.id, exercise_id: p1.exercise_id, set_number: 1, weight_kg: 20, reps: 10, completed: true })
    expect((await rpc(coach, 'deleteProgramExercise', p1.id)).status).toBe(200)
    expect((await rpc(coach, 'deleteProgramExercise', p2.id)).status).toBe(200)
    const after = (await rpc(c, 'loadAthleteData', c.id)).data
    expect(after.programExercises.map((p: PE) => p.id)).not.toContain(p1.id)
    expect(after.archivedProgramExercises.map((p: PE) => p.id)).toContain(p1.id)
    expect(after.archivedProgramExercises.map((p: PE) => p.id)).not.toContain(p2.id)
    expect(after.sets.filter((r: { program_exercise_id: string }) => r.program_exercise_id === p1.id)).toHaveLength(1)
    // reorder only takes the visible exercises
    const ids = dayPes(after, day.id).map((p) => p.id)
    expect((await rpc(coach, 'reorderDay', day.id, ids)).status).toBe(200)
  })

  it('coach previews, then brings old plans to the standard; history kept; in-progress plans skipped', async () => {
    const c = await signUp('antigo@test.dev', { invite: (await rpc(coach, 'getInviteCode')).data })
    const busy = await signUp('ocupado@test.dev', { invite: (await rpc(coach, 'getInviteCode')).data })
    const d = (await rpc(coach, 'loadAthleteData', c.id)).data
    const [d1, d2] = [...d.days].sort((a: { position: number }, b: { position: number }) => a.position - b.position)
    const p1 = dayPes(d, d1.id), p2 = dayPes(d, d2.id)
    // an "old" plan: day 1 without cardio and with 2 extra strength exercises (9 in total), day 2 without mobility
    await rpc(coach, 'deleteProgramExercise', p1[7].id)
    const extras = ['leg-extension', 'face-pull']
    const added: PE[] = []
    for (const [i, ex] of extras.entries()) added.push((await rpc(coach, 'addProgramExercise', { day_id: d1.id, exercise_id: ex, position: 10 + i, sets: 3, reps_min: 10, reps_max: 12, per_side: false, rest_seconds: 60, target_load_kg: 30, coach_notes: '' })).data)
    await rpc(coach, 'deleteProgramExercise', p2[0].id)
    await rpc(coach, 'updateProgramExercise', p1[1].id, { target_load_kg: 42.5 })
    // the client logged the last extra — it must stay in the history
    const s = (await rpc(c, 'startSession', { athleteId: c.id, programId: d.program.id, dayId: d1.id, week: 1 })).data
    await rpc(c, 'upsertSet', { session_id: s.id, athlete_id: c.id, program_exercise_id: added[1].id, exercise_id: 'face-pull', set_number: 1, weight_kg: 15, reps: 12, completed: true })
    await rpc(c, 'updateSession', s.id, { status: 'completed', completed_at: new Date().toISOString() })
    // the other client is mid-workout on a broken plan
    const bd = (await rpc(coach, 'loadAthleteData', busy.id)).data
    await rpc(coach, 'deleteProgramExercise', dayPes(bd, bd.days[0].id)[0].id)
    await rpc(busy, 'startSession', { athleteId: busy.id, programId: bd.program.id, dayId: bd.days[0].id, week: 1 })

    expect((await rpc(c, 'standardizePlans', true)).status).toBe(403)
    const preview = (await rpc(coach, 'standardizePlans', true)).data
    const mine = preview.find((r: { athleteId: string }) => r.athleteId === c.id)
    expect(mine.status).toBe('pending')
    expect(mine.days).toHaveLength(2)
    const md1 = mine.days.find((x: { dayId: string }) => x.dayId === d1.id)
    expect(md1).toMatchObject({ before: 9, remove: extras })
    expect(md1.add.map(block)).toEqual(['cardio'])
    expect(mine.days.find((x: { dayId: string }) => x.dayId === d2.id).add.map(block)).toEqual(['mobility'])
    expect(preview.find((r: { athleteId: string }) => r.athleteId === busy.id).status).toBe('in_progress')
    // preview changed nothing
    expect(dayPes((await rpc(coach, 'loadAthleteData', c.id)).data, d1.id)).toHaveLength(9)

    const res = (await rpc(coach, 'standardizePlans', false)).data
    expect(res.find((r: { athleteId: string }) => r.athleteId === c.id).status).toBe('updated')
    expect(res.find((r: { athleteId: string }) => r.athleteId === busy.id).status).toBe('in_progress')
    const after = (await rpc(c, 'loadAthleteData', c.id)).data
    for (const day of after.days) expect(standard(dayPes(after, day.id))).toBe(true)
    // the coach's main exercises kept their order and load
    const main1 = dayPes(after, d1.id).slice(1, 7)
    expect(main1.map((p) => p.id)).toEqual(p1.slice(1, 7).map((p) => p.id))
    expect(main1[0]).toMatchObject({ target_load_kg: 42.5 })
    // the logged extra is out of the plan but still in the history with its set
    expect(after.archivedProgramExercises.map((p: PE) => p.id)).toContain(added[1].id)
    expect(after.sets.filter((r: { program_exercise_id: string }) => r.program_exercise_id === added[1].id)).toHaveLength(1)
    // the busy client was not touched; a second run finds nothing to do for the updated one
    expect(dayPes((await rpc(coach, 'loadAthleteData', busy.id)).data, bd.days[0].id)).toHaveLength(7)
    const again = (await rpc(coach, 'standardizePlans', true)).data
    expect(again.find((r: { athleteId: string }) => r.athleteId === c.id).status).toBe('ok')
  })
})
