// HYBRID STRENGTH · self-hosted backend (Cloudflare Worker + D1 + R2).
//
// Same security model as the Supabase version (supabase/migrations/*):
//   * an athlete only reads/writes her own data;
//   * a coach only reads (and edits the plan / notes / chat of) athletes whose
//     athlete_profiles.coach_id is the coach;
//   * roles are never chosen by the client — the first account of a fresh
//     install becomes the coach, everyone else is an athlete.
// Every handler derives the user from the HttpOnly session cookie and filters
// every query by it. Queries are always parameterised.

import { EXERCISE_CATEGORY, EXERCISE_IDS } from './exerciseIds'
import templates from './programTemplates.json'

// ------------------------------------------------------------------ platform types (minimal)

export interface Stmt {
  bind(...values: unknown[]): Stmt
  first<T = Record<string, unknown>>(): Promise<T | null>
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>
  run(): Promise<{ meta?: { changes?: number } }>
}
export interface Db {
  prepare(sql: string): Stmt
  batch(stmts: Stmt[]): Promise<unknown>
}
export interface Bucket {
  put(key: string, value: ArrayBuffer | ReadableStream, opts?: { httpMetadata?: { contentType?: string } }): Promise<unknown>
  get(key: string, opts?: { range?: { offset: number; length?: number } }): Promise<{ body: ReadableStream | null; size: number; httpMetadata?: { contentType?: string } } | null>
  head(key: string): Promise<{ size: number; httpMetadata?: { contentType?: string } } | null>
  delete(key: string): Promise<unknown>
}
export interface HsEnv { DB?: Db; STORAGE?: Bucket }

type Row = Record<string, unknown>

class HttpError extends Error {
  constructor(public status: number, message: string) { super(message) }
}
const bad = (m: string) => new HttpError(400, m)
const forbidden = () => new HttpError(403, 'Sem permissão')

const EXERCISES = new Set(EXERCISE_IDS)
const SESSION_DAYS = 60
const COOKIE = 'hs_session'
const MAX_PHOTO = 10 * 1024 * 1024
const PHOTO_TYPES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/heic': 'heic', 'image/heif': 'heif' }

const MAX_VIDEO = 95 * 1024 * 1024 // platform request limit is 100 MB
const VIDEO_TYPES: Record<string, string> = { 'video/mp4': 'mp4', 'video/quicktime': 'mov', 'video/webm': 'webm', 'video/3gpp': '3gp', 'video/x-m4v': 'm4v' }

const now = () => new Date().toISOString()
const uuid = () => crypto.randomUUID()

// ------------------------------------------------------------------ validation

function str(v: unknown, max: number, opts: { min?: number; nullable?: boolean } = {}): string | null {
  if (v == null) { if (opts.nullable) return null; throw bad('Campo obrigatório') }
  if (typeof v !== 'string') throw bad('Texto inválido')
  if (v.length > max || v.length < (opts.min ?? 0)) throw bad('Texto com tamanho inválido')
  return v
}
function int(v: unknown, min: number, max: number, nullable = false): number | null {
  if (v == null || v === '') { if (nullable) return null; throw bad('Número obrigatório') }
  const n = typeof v === 'string' ? Number(v) : v
  if (typeof n !== 'number' || !Number.isInteger(n) || n < min || n > max) throw bad('Número inválido')
  return n
}
function num(v: unknown, min: number, max: number, nullable = true): number | null {
  if (v == null || v === '') { if (nullable) return null; throw bad('Número obrigatório') }
  const n = typeof v === 'string' ? Number(v) : v
  if (typeof n !== 'number' || !Number.isFinite(n) || n < min || n > max) throw bad('Número inválido')
  return n
}
function bool(v: unknown): number {
  if (typeof v !== 'boolean') throw bad('Valor inválido')
  return v ? 1 : 0
}
function oneOf<T extends string>(v: unknown, values: readonly T[], nullable = false): T | null {
  if (v == null) { if (nullable) return null; throw bad('Valor obrigatório') }
  if (typeof v !== 'string' || !values.includes(v as T)) throw bad('Valor inválido')
  return v as T
}
function date(v: unknown): string {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(v))) throw bad('Data inválida')
  return v
}
function stamp(v: unknown, nullable = true): string | null {
  if (v == null) { if (nullable) return null; throw bad('Data obrigatória') }
  if (typeof v !== 'string' || v.length > 40 || Number.isNaN(Date.parse(v))) throw bad('Data inválida')
  return new Date(v).toISOString()
}
function id(v: unknown): string {
  if (typeof v !== 'string' || !/^[0-9a-f-]{36}$/.test(v)) throw bad('Identificador inválido')
  return v
}
const CUSTOM_ID = /^c-[0-9a-f-]{36}$/
function exerciseId(v: unknown): string {
  if (typeof v !== 'string' || !(EXERCISES.has(v) || CUSTOM_ID.test(v))) throw bad('Exercício inválido')
  return v
}
function strList(v: unknown, maxItems: number, maxLen: number): string[] {
  if (v == null) return []
  if (!Array.isArray(v) || v.length > maxItems) throw bad('Lista inválida')
  return v.map((x) => (str(x, maxLen) as string).trim()).filter(Boolean)
}
function obj(v: unknown): Row {
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw bad('Dados inválidos')
  return v as Row
}

// ------------------------------------------------------------------ row helpers

const BOOL_COLS = new Set(['active', 'per_side', 'completed', 'technique_ok', 'pinned'])
function out<T = Row>(r: Row | null): T {
  if (!r) return r as T
  const o: Row = {}
  for (const [k, v] of Object.entries(r)) o[k] = BOOL_COLS.has(k) ? Boolean(v) : k === 'set_loads' && typeof v === 'string' ? JSON.parse(v) : v
  return o as T
}
const outAll = <T = Row>(rs: Row[]) => rs.map((r) => out<T>(r))

async function first(db: Db, sql: string, ...args: unknown[]) { return db.prepare(sql).bind(...args).first<Row>() }
async function all(db: Db, sql: string, ...args: unknown[]) { return (await db.prepare(sql).bind(...args).all<Row>()).results }
async function run(db: Db, sql: string, ...args: unknown[]) { return db.prepare(sql).bind(...args).run() }

function insert(db: Db, table: string, row: Row): Stmt {
  const keys = Object.keys(row)
  return db.prepare(`INSERT INTO ${table} (${keys.join(', ')}) VALUES (${keys.map(() => '?').join(', ')})`).bind(...keys.map((k) => row[k]))
}

/** UPDATE with a whitelisted, validated patch; returns the new row. */
async function patchRow(db: Db, table: string, rowId: string, patch: Row, spec: Record<string, (v: unknown) => unknown>, touch = false): Promise<Row> {
  const sets: string[] = [], vals: unknown[] = []
  for (const [k, v] of Object.entries(patch)) {
    const f = spec[k]
    if (!f) continue // ignore unknown / read-only fields
    sets.push(`${k} = ?`); vals.push(f(v))
  }
  if (touch) { sets.push('updated_at = ?'); vals.push(now()) }
  if (!sets.length) return (await first(db, `SELECT * FROM ${table} WHERE id = ?`, rowId)) as Row
  const r = await first(db, `UPDATE ${table} SET ${sets.join(', ')} WHERE id = ? RETURNING *`, ...vals, rowId)
  if (!r) throw new HttpError(404, 'Não encontrado')
  return r
}

// ------------------------------------------------------------------ crypto

const enc = new TextEncoder()
const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('')
const b64 = (b: Uint8Array) => btoa(String.fromCharCode(...b))
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
function randomBytes(n: number) { const a = new Uint8Array(n); crypto.getRandomValues(a); return a }
async function sha256(s: string) { return hex(await crypto.subtle.digest('SHA-256', enc.encode(s))) }

const PBKDF2_ITER = 100_000
async function pbkdf2(password: string, salt: Uint8Array<ArrayBuffer>, iter: number) {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits'])
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, key, 256))
}
async function hashPassword(password: string) {
  const salt = randomBytes(16)
  return `pbkdf2$${PBKDF2_ITER}$${b64(salt)}$${b64(await pbkdf2(password, salt, PBKDF2_ITER))}`
}
function sameBytes(a: Uint8Array, b: Uint8Array) {
  if (a.length !== b.length) return false
  let d = 0
  for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i]
  return d === 0
}
async function verifyPassword(password: string, stored: string) {
  const [alg, iter, salt, hash] = stored.split('$')
  if (alg !== 'pbkdf2') return false
  return sameBytes(await pbkdf2(password, unb64(salt), Number(iter)), unb64(hash))
}
function tempPassword() {
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789'
  return [...randomBytes(10)].map((x) => alphabet[x % alphabet.length]).join('')
}

// ------------------------------------------------------------------ sessions

function getCookie(req: Request, name: string) {
  const c = req.headers.get('cookie') ?? ''
  for (const part of c.split(';')) {
    const [k, ...v] = part.trim().split('=')
    if (k === name) return v.join('=')
  }
  return null
}
function sessionCookie(token: string, maxAge: number) {
  return `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`
}
async function createSession(db: Db, userId: string) {
  const token = hex(randomBytes(32))
  const expires = new Date(Date.now() + SESSION_DAYS * 86400_000).toISOString()
  await run(db, 'INSERT INTO auth_sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)', await sha256(token), userId, expires)
  return sessionCookie(token, SESSION_DAYS * 86400)
}
interface Me { id: string; email: string; role: 'athlete' | 'coach'; must_change: boolean; frozen: boolean }
async function currentUser(db: Db, req: Request): Promise<Me | null> {
  const token = getCookie(req, COOKIE)
  if (!token || !/^[0-9a-f]{64}$/.test(token)) return null
  const r = await first(db, `SELECT u.id, u.email, u.must_change, p.role, a.frozen_at FROM auth_sessions s
    JOIN users u ON u.id = s.user_id JOIN profiles p ON p.id = u.id LEFT JOIN athlete_profiles a ON a.id = u.id
    WHERE s.token_hash = ? AND s.expires_at > ?`, await sha256(token), now())
  return r ? { id: r.id as string, email: r.email as string, role: r.role as Me['role'], must_change: Boolean(r.must_change), frozen: r.role === 'athlete' && !!r.frozen_at } : null
}

/** Simple brute-force guard: max 10 failed logins per e-mail per 15 min. */
async function tooManyAttempts(db: Db, key: string) {
  const since = new Date(Date.now() - 15 * 60_000).toISOString()
  await run(db, 'DELETE FROM login_attempts WHERE at < ?', new Date(Date.now() - 86400_000).toISOString())
  const r = await first(db, 'SELECT count(*) AS n FROM login_attempts WHERE key = ? AND at > ?', key, since)
  return Number(r?.n ?? 0) >= 10
}

// ------------------------------------------------------------------ permission helpers

async function isCoachOf(db: Db, me: Me, athleteId: string) {
  if (me.role !== 'coach') return false
  return !!(await first(db, 'SELECT 1 AS x FROM athlete_profiles WHERE id = ? AND coach_id = ?', athleteId, me.id))
}
async function canView(db: Db, me: Me, athleteId: string) {
  return athleteId === me.id || isCoachOf(db, me, athleteId)
}
async function mustView(db: Db, me: Me, athleteId: unknown) {
  const a = id(athleteId)
  if (!(await canView(db, me, a))) throw forbidden()
  return a
}
async function mustCoach(db: Db, me: Me, athleteId: string | null | undefined) {
  if (!athleteId || !(await isCoachOf(db, me, athleteId))) throw forbidden()
}
async function programAthlete(db: Db, programId: string) {
  return ((await first(db, 'SELECT athlete_id FROM programs WHERE id = ?', programId))?.athlete_id as string) ?? null
}
async function dayAthlete(db: Db, dayId: string) {
  return ((await first(db, 'SELECT p.athlete_id FROM program_days d JOIN programs p ON p.id = d.program_id WHERE d.id = ?', dayId))?.athlete_id as string) ?? null
}
async function peAthlete(db: Db, peId: string) {
  return ((await first(db, `SELECT p.athlete_id FROM program_exercises pe JOIN program_days d ON d.id = pe.day_id
    JOIN programs p ON p.id = d.program_id WHERE pe.id = ?`, peId))?.athlete_id as string) ?? null
}
async function sessionAthlete(db: Db, sessionId: string) {
  return ((await first(db, 'SELECT athlete_id FROM workout_sessions WHERE id = ?', sessionId))?.athlete_id as string) ?? null
}

// ------------------------------------------------------------------ program template

function mondayOfThisWeek() {
  const d = new Date()
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7))
  return d.toISOString().slice(0, 10)
}
export const TEMPLATE_IDS: readonly string[] = templates.templates.map((t) => t.id)
const DEFAULT_TEMPLATE = 'glutes'
function templateId(v: unknown): string {
  if (typeof v !== 'string' || !TEMPLATE_IDS.includes(v)) throw bad('Modelo de programa inválido')
  return v
}
/** "Hipertrofia Geral · 8 semanas"; 12-week templates already carry the length in the name. */
export function programName(t: { name: string; weeks: number }) {
  return /semanas/i.test(t.name) ? t.name : `${t.name} · ${t.weeks} semanas`
}
function defaultProgramStatements(db: Db, athleteId: string, tid: string = DEFAULT_TEMPLATE): Stmt[] {
  const template = templates.templates.find((t) => t.id === tid) ?? templates.templates[0]
  const programId = uuid(), ts = now()
  const out: Stmt[] = [
    db.prepare('UPDATE programs SET active = 0 WHERE athlete_id = ? AND active = 1').bind(athleteId),
    insert(db, 'programs', { id: programId, athlete_id: athleteId, name: programName(template), start_date: mondayOfThisWeek(), weeks: template.weeks, active: 1, created_at: ts }),
  ]
  for (const p of template.phases) out.push(insert(db, 'program_phases', { id: uuid(), program_id: programId, ...p }))
  for (const d of template.days) {
    const dayId = uuid()
    out.push(insert(db, 'program_days', { id: dayId, program_id: programId, position: d.position, code: d.code, name: d.name, focus: d.focus, weekday: d.weekday }))
    for (const e of d.exercises) {
      out.push(insert(db, 'program_exercises', {
        id: uuid(), day_id: dayId, exercise_id: e.slug, position: e.position, sets: e.sets, reps_min: e.reps_min, reps_max: e.reps_max,
        per_side: e.per_side ? 1 : 0, rest_seconds: e.rest_seconds, target_load_kg: null, coach_notes: '', updated_at: ts,
      }))
    }
  }
  return out
}

// ------------------------------------------------------------------ auth endpoints

async function signUp(db: Db, body: Row) {
  const email = (str(body.email, 254, { min: 3 }) as string).trim().toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw bad('Unable to validate email address: invalid format')
  const password = str(body.password, 200) as string
  if (password.length < 8) throw bad('Password should be at least 8 characters')
  const fullName = ((str(body.full_name ?? '', 100) as string).trim()) || email.split('@')[0]
  const invite = ((str(body.invite ?? '', 40) as string).trim().toLowerCase())
  if (await first(db, 'SELECT 1 AS x FROM users WHERE email = ?', email)) throw bad('User already registered')

  const userId = uuid(), ts = now()
  const anyProfile = await first(db, 'SELECT 1 AS x FROM profiles LIMIT 1')
  const stmts: Stmt[] = [insert(db, 'users', { id: userId, email, pass_hash: await hashPassword(password), must_change: 0, created_at: ts })]
  let claimed: string | null = null
  if (!anyProfile && !invite) {
    // fresh install: the first account is the coach
    stmts.push(insert(db, 'profiles', { id: userId, role: 'coach', full_name: fullName, created_at: ts }))
  } else {
    // everyone else needs a valid invite: a personal one (single use) or the coach's general link (if enabled)
    const res = await resolveInvite(db, invite, userId)
    if (res.personal) claimed = invite
    const coach = { id: res.coachId }
    stmts.push(insert(db, 'profiles', { id: userId, role: 'athlete', full_name: fullName, created_at: ts }))
    stmts.push(insert(db, 'athlete_profiles', {
      id: userId, coach_id: (coach?.id as string) ?? null, age: null, height_cm: null,
      training_level: 'Iniciante / Intermediário', injuries: 'Nenhuma relatada', goal: null, goal_type: null, created_at: ts,
    }))
    const tpl = coach ? (await first(db, 'SELECT default_template FROM coach_settings WHERE coach_id = ?', coach.id))?.default_template as string | undefined : undefined
    stmts.push(...defaultProgramStatements(db, userId, tpl && TEMPLATE_IDS.includes(tpl) ? tpl : DEFAULT_TEMPLATE))
  }
  try { await db.batch(stmts) } catch (e) {
    if (claimed) await run(db, 'UPDATE invites SET used_by = NULL, used_at = NULL WHERE code = ? AND used_by = ?', claimed, userId)
    throw e
  }
  return { user: { id: userId, email }, cookie: await createSession(db, userId) }
}

async function generalLinkEnabled(db: Db, coachId: string) {
  const r = await first(db, 'SELECT general_link FROM coach_settings WHERE coach_id = ?', coachId)
  return r ? Boolean(r.general_link) : true
}

/**
 * Personal invites are claimed atomically by `userId` (single use). The general link works only
 * while the coach keeps it enabled. Throws INVITE_USED / INVITE_REQUIRED.
 */
async function resolveInvite(db: Db, code: string, userId: string): Promise<{ coachId: string; personal: boolean }> {
  if (code) {
    const p = await first(db, 'UPDATE invites SET used_by = ?, used_at = ? WHERE code = ? AND used_by IS NULL RETURNING coach_id', userId, now(), code)
    if (p) return { coachId: p.coach_id as string, personal: true }
    if (await first(db, 'SELECT 1 AS x FROM invites WHERE code = ?', code)) throw bad('INVITE_USED')
    const g = await first(db, "SELECT id FROM profiles WHERE invite_code = ? AND role = 'coach'", code)
    if (g && await generalLinkEnabled(db, g.id as string)) return { coachId: g.id as string, personal: false }
  }
  throw bad('INVITE_REQUIRED')
}

async function signIn(db: Db, body: Row) {
  const email = (str(body.email, 254) as string).trim().toLowerCase()
  const password = str(body.password, 200) as string
  if (await tooManyAttempts(db, email)) throw new HttpError(429, 'Email rate limit exceeded')
  const u = await first(db, 'SELECT id, email, pass_hash, must_change FROM users WHERE email = ?', email)
  if (!u || !(await verifyPassword(password, u.pass_hash as string))) {
    await run(db, 'INSERT INTO login_attempts (key, at) VALUES (?, ?)', email, now())
    throw bad('Invalid login credentials')
  }
  await run(db, 'DELETE FROM auth_sessions WHERE user_id = ? AND expires_at < ?', u.id, now())
  return { user: { id: u.id as string, email: u.email as string, must_change: Boolean(u.must_change) }, cookie: await createSession(db, u.id as string) }
}

// ------------------------------------------------------------------ RPC handlers

type Handler = (db: Db, me: Me, args: unknown[], env: HsEnv) => Promise<unknown>

const PE_SPEC: Record<string, (v: unknown) => unknown> = {
  exercise_id: exerciseId,
  position: (v) => int(v, 0, 1000),
  sets: (v) => int(v, 1, 10),
  reps_min: (v) => int(v, 1, 600),
  reps_max: (v) => int(v, 1, 600),
  per_side: bool,
  rest_seconds: (v) => int(v, 0, 600),
  target_load_kg: (v) => num(v, 0, 500),
  coach_notes: (v) => str(v ?? '', 2000),
  athlete_change: (v) => oneOf(v, ['swapped', 'added'] as const, true),
  original_exercise_id: (v) => (v == null ? null : exerciseId(v)),
  set_loads: setLoads,
}

/** Planned kg per set: null, or up to 10 entries (kg or null); stored as JSON. */
function setLoads(v: unknown): string | null {
  if (v == null) return null
  if (!Array.isArray(v) || v.length > 10) throw bad('Cargas por série inválidas')
  const a = v.map((x) => num(x, 0, 500))
  return a.some((x) => x != null) ? JSON.stringify(a) : null
}

const ATHLETE_SPEC: Record<string, (v: unknown) => unknown> = {
  age: (v) => int(v, 10, 100, true),
  height_cm: (v) => num(v, 100, 230),
  training_level: (v) => str(v, 200, { nullable: true }),
  injuries: (v) => str(v, 2000, { nullable: true }),
  goal: (v) => str(v, 2000, { nullable: true }),
  goal_type: (v) => oneOf(v, ['lose_fat', 'gain_muscle', 'recomp', 'performance'] as const, true),
}

const BM_SPEC: Record<string, (v: unknown) => unknown> = {
  measured_on: date,
  weight_kg: (v) => num(v, 25, 300),
  waist_cm: (v) => num(v, 30, 250),
  hip_cm: (v) => num(v, 30, 250),
  thigh_cm: (v) => num(v, 20, 150),
  chest_cm: (v) => num(v, 50, 250),
  arm_cm: (v) => num(v, 15, 80),
  notes: (v) => str(v ?? '', 2000),
}

async function readMeasurementPhotoPath(db: Db, me: Me, v: unknown) {
  if (v == null) return null
  const p = str(v, 200) as string
  if (!p.startsWith(`${me.id}/`) || !/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|png|webp|heic|heif)$/.test(p)) throw bad('Foto inválida')
  return p
}

async function athleteOwnsSessionAndPe(db: Db, me: Me, sessionId: string, peId: string) {
  if ((await sessionAthlete(db, sessionId)) !== me.id || (await peAthlete(db, peId)) !== me.id) throw forbidden()
}

/** Take an exercise out of a plan. Logged sets cascade on delete, so a logged one is only hidden. */
async function removePe(db: Db, pe: string) {
  if (await first(db, 'SELECT 1 AS x FROM set_records WHERE program_exercise_id = ? LIMIT 1', pe)) {
    await run(db, 'UPDATE program_exercises SET removed_at = ?, updated_at = ? WHERE id = ?', now(), now(), pe)
  } else {
    await run(db, 'DELETE FROM program_exercises WHERE id = ?', pe)
  }
}

// ------------------------------------------------------------------ HYBRID standard: 8 exercises per workout
// 1 mobility/activation + 6 strength (the client's goal) + 1 cardio finisher of 15 minutes.
type Block = 'mobility' | 'main' | 'cardio'
type TplEx = (typeof templates.templates)[number]['days'][number]['exercises'][number]
const STD_MAIN = 6, CARDIO_MIN = 15
const GYM_CARDIO = ['treadmill-run', 'stationary-bike', 'rowing-machine', 'incline-treadmill-walk', 'elliptical', 'stair-climber']
const GYM_POOL = ['goblet-squat', 'romanian-deadlift', 'seated-cable-row', 'dumbbell-bench-press', 'lat-pulldown', 'hip-thrust', 'dumbbell-shoulder-press', 'plank']
const HOME_POOL = ['bodyweight-squat', 'pushups', 'inverted-row', 'single-leg-glute-bridge', 'bodyweight-walking-lunge', 'plank', 'dead-bug']
const TPL_DAY = new Map(templates.templates.flatMap((t) => t.days.map((d) => [d.code, d] as const)))

function blockOf(exId: string, custom: Map<string, string>): Block {
  const c = EXERCISE_CATEGORY[exId] ?? custom.get(exId)
  return c === 'mobility' ? 'mobility' : c === 'cardio' ? 'cardio' : 'main'
}
const isHomeCat = (c: string | undefined) => c === 'home' || c === 'bodyweight'

interface DayPlan {
  dayId: string; name: string; before: number
  keep: { id: string; position: number; cardio: boolean }[]
  add: (TplEx & { position: number })[]
  remove: { id: string; exerciseId: string; logged: boolean }[]
}

function planDay(day: Row, pes: Row[], logged: Set<string>, custom: Map<string, string>): DayPlan | null {
  const sorted = [...pes].sort((a, b) => Number(a.position) - Number(b.position))
  const by = (b: Block) => sorted.filter((p) => blockOf(p.exercise_id as string, custom) === b)
  const mob = by('mobility'), main = by('main'), car = by('cardio')
  const ok = sorted.length === 8 && blockOf(sorted[0].exercise_id as string, custom) === 'mobility'
    && blockOf(sorted[7].exercise_id as string, custom) === 'cardio' && main.length === STD_MAIN
    && Number(sorted[7].sets) === 1 && Number(sorted[7].reps_min) === CARDIO_MIN
  if (ok) return null
  const tpl = TPL_DAY.get(String(day.code ?? ''))
  const tplBlock = (b: Block) => (tpl?.exercises ?? []).filter((e) => blockOf(e.slug, custom) === b).sort((a, b2) => a.position - b2.position)
  const home = main.length ? main.filter((p) => isHomeCat(EXERCISE_CATEGORY[p.exercise_id as string])).length * 2 > main.length : false
  const used = new Set(sorted.map((p) => p.exercise_id as string))
  const add: DayPlan['add'] = []
  const fresh = (e: TplEx) => { used.add(e.slug); return e }
  // mobility
  const mobKeep = mob[0]
  if (!mobKeep) {
    const focus = `${day.name ?? ''} ${day.focus ?? ''}`
    const slug = tplBlock('mobility')[0]?.slug
      ?? (/inferior|perna|gl[uú]te|quadr|posterior|lower|leg/i.test(focus) ? 'worlds-greatest-stretch' : /superior|peito|costa|ombro|bra[cç]o|upper/i.test(focus) ? 'arm-circles' : 'inchworm')
    const perSide = slug === 'worlds-greatest-stretch' || slug === 'kneeling-hip-flexor'
    add.push({ ...fresh({ slug, sets: 2, reps_min: perSide ? 6 : 8, reps_max: perSide ? 8 : 10, per_side: perSide, rest_seconds: 0, position: 0 }), position: 1 })
  }
  // main block: the coach's exercises in their order, filled up to 6
  const mainKeep = main.slice(0, STD_MAIN)
  const fill: TplEx[] = []
  for (const e of tplBlock('main')) if (mainKeep.length + fill.length < STD_MAIN && !used.has(e.slug)) fill.push(fresh(e))
  for (const slug of home ? HOME_POOL : GYM_POOL) {
    if (mainKeep.length + fill.length >= STD_MAIN) break
    if (!used.has(slug)) fill.push(fresh(slug === 'plank' ? { slug, sets: 3, reps_min: 30, reps_max: 45, per_side: false, rest_seconds: 60, position: 0 } : { slug, sets: 3, reps_min: 10, reps_max: 12, per_side: false, rest_seconds: 90, position: 0 }))
  }
  // cardio finisher
  const carKeep = car[0]
  if (!carKeep) {
    const slug = tplBlock('cardio')[0]?.slug ?? (home ? 'outdoor-run' : GYM_CARDIO[(Number(day.position) - 1 + GYM_CARDIO.length) % GYM_CARDIO.length])
    add.push({ ...fresh({ slug, sets: 1, reps_min: CARDIO_MIN, reps_max: CARDIO_MIN, per_side: false, rest_seconds: 0, position: 0 }), position: 8 })
  }
  const keep: DayPlan['keep'] = []
  if (mobKeep) keep.push({ id: mobKeep.id as string, position: 1, cardio: false })
  mainKeep.forEach((p, i) => keep.push({ id: p.id as string, position: 2 + i, cardio: false }))
  fill.forEach((e, i) => add.push({ ...e, position: 2 + mainKeep.length + i }))
  if (carKeep) keep.push({ id: carKeep.id as string, position: 8, cardio: true })
  const kept = new Set(keep.map((k) => k.id))
  const remove = sorted.filter((p) => !kept.has(p.id as string))
    .map((p) => ({ id: p.id as string, exerciseId: p.exercise_id as string, logged: logged.has(p.id as string) }))
  return { dayId: day.id as string, name: String(day.name ?? ''), before: sorted.length, keep, add, remove }
}

async function coachInviteCode(db: Db, me: Me, reset: boolean) {
  if (me.role !== 'coach') throw bad('Apenas treinadores têm link de convite')
  if (!reset) {
    const r = await first(db, 'SELECT invite_code FROM profiles WHERE id = ?', me.id)
    if (r?.invite_code) return r.invite_code as string
  }
  for (;;) {
    const code = hex(randomBytes(5))
    if (await first(db, 'SELECT 1 AS x FROM profiles WHERE invite_code = ?', code)) continue
    await run(db, 'UPDATE profiles SET invite_code = ? WHERE id = ?', code, me.id)
    return code
  }
}

const PROFILE_COLS = 'id, role, full_name, created_at'

const rpc: Record<string, Handler> = {
  async getMyProfile(db, me) {
    const p = await first(db, `SELECT ${PROFILE_COLS} FROM profiles WHERE id = ?`, me.id)
    return p ? { ...p, frozen: me.frozen } : p
  },
  async getAthleteProfile(db, me, [a]) {
    return first(db, 'SELECT * FROM athlete_profiles WHERE id = ?', await mustView(db, me, a))
  },
  async listMyAthletes(db, me) {
    if (me.role !== 'coach') return []
    const rows = await all(db, `SELECT a.*, p.role AS p_role, p.full_name AS p_full_name, p.created_at AS p_created_at
      FROM athlete_profiles a JOIN profiles p ON p.id = a.id WHERE a.coach_id = ? ORDER BY p.full_name`, me.id)
    return rows.map((r) => {
      const { p_role, p_full_name, p_created_at, ...athlete } = r
      return { athlete, profile: { id: r.id, role: p_role, full_name: p_full_name, created_at: p_created_at } }
    })
  },
  async loadAthleteData(db, me, [a]) {
    const athleteId = await mustView(db, me, a)
    const [profile, athlete, program] = await Promise.all([
      first(db, `SELECT ${PROFILE_COLS} FROM profiles WHERE id = ?`, athleteId),
      first(db, 'SELECT * FROM athlete_profiles WHERE id = ?', athleteId),
      first(db, 'SELECT * FROM programs WHERE athlete_id = ? AND active = 1 ORDER BY created_at DESC LIMIT 1', athleteId),
    ])
    if (!profile || !athlete) throw new HttpError(404, 'Atleta não encontrada')
    let phases: Row[] = [], days: Row[] = [], pes: Row[] = []
    if (program) {
      ;[phases, days, pes] = await Promise.all([
        all(db, 'SELECT * FROM program_phases WHERE program_id = ? ORDER BY week_from', program.id),
        all(db, 'SELECT * FROM program_days WHERE program_id = ? ORDER BY position', program.id),
        all(db, `SELECT pe.* FROM program_exercises pe JOIN program_days d ON d.id = pe.day_id
          WHERE d.program_id = ? AND pe.removed_at IS NULL ORDER BY pe.position`, program.id),
      ])
    }
    // days / exercises of previous (archived) plans, so old workouts still show in the history —
    // plus exercises taken out of the current plan after they were logged
    const [archivedDays, archivedProgramExercises] = await Promise.all([
      all(db, `SELECT d.* FROM program_days d JOIN programs p ON p.id = d.program_id WHERE p.athlete_id = ? AND p.active = 0`, athleteId),
      all(db, `SELECT pe.* FROM program_exercises pe JOIN program_days d ON d.id = pe.day_id JOIN programs p ON p.id = d.program_id
        WHERE p.athlete_id = ? AND (p.active = 0 OR pe.removed_at IS NOT NULL)`, athleteId),
    ])
    const [sessions, sets, feedback, measurements, notes, water] = await Promise.all([
      all(db, 'SELECT * FROM workout_sessions WHERE athlete_id = ? ORDER BY started_at', athleteId),
      all(db, 'SELECT * FROM set_records WHERE athlete_id = ? ORDER BY id', athleteId),
      all(db, 'SELECT * FROM exercise_feedback WHERE athlete_id = ? ORDER BY id', athleteId),
      all(db, 'SELECT * FROM body_measurements WHERE athlete_id = ? ORDER BY measured_on, created_at', athleteId),
      all(db, 'SELECT * FROM coach_notes WHERE athlete_id = ? ORDER BY created_at DESC', athleteId),
      all(db, 'SELECT * FROM water_logs WHERE athlete_id = ? ORDER BY day', athleteId),
    ])
    return {
      athleteId, profile, athlete, program: program ? out(program) : null, phases, days, programExercises: outAll(pes),
      sessions, sets: outAll(sets), feedback: outAll(feedback), measurements, notes, water,
      archivedDays, archivedProgramExercises: outAll(archivedProgramExercises),
    }
  },

  // ---------------------------------------------------------------- workouts
  async startSession(db, me, [p]) {
    const o = obj(p)
    const athleteId = id(o.athleteId), programId = id(o.programId), dayId = id(o.dayId)
    const week = int(o.week, 1, 52)
    if (athleteId !== me.id || (await programAthlete(db, programId)) !== me.id) throw forbidden()
    if (!(await first(db, 'SELECT 1 AS x FROM program_days WHERE id = ? AND program_id = ?', dayId, programId))) throw forbidden()
    const ts = now()
    const row = { id: uuid(), athlete_id: me.id, program_id: programId, program_day_id: dayId, week_number: week, status: 'in_progress', started_at: ts, completed_at: null, athlete_notes: '', updated_at: ts }
    await insert(db, 'workout_sessions', row).run()
    return row
  },
  async upsertSet(db, me, [r]) {
    const o = obj(r)
    const sessionId = id(o.session_id), peId = id(o.program_exercise_id)
    if (o.athlete_id !== me.id) throw forbidden()
    await athleteOwnsSessionAndPe(db, me, sessionId, peId)
    const row = {
      id: uuid(), session_id: sessionId, athlete_id: me.id, program_exercise_id: peId, exercise_id: exerciseId(o.exercise_id),
      set_number: int(o.set_number, 1, 10), weight_kg: num(o.weight_kg, 0, 500), reps: int(o.reps, 0, 600, true),
      completed: bool(o.completed), updated_at: now(),
    }
    return out(await first(db, `INSERT INTO set_records (id, session_id, athlete_id, program_exercise_id, exercise_id, set_number, weight_kg, reps, completed, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (session_id, program_exercise_id, set_number) DO UPDATE SET
        exercise_id = excluded.exercise_id, weight_kg = excluded.weight_kg, reps = excluded.reps,
        completed = excluded.completed, updated_at = excluded.updated_at
      RETURNING *`, row.id, row.session_id, row.athlete_id, row.program_exercise_id, row.exercise_id, row.set_number, row.weight_kg, row.reps, row.completed, row.updated_at))
  },
  async upsertFeedback(db, me, [r]) {
    const o = obj(r)
    const sessionId = id(o.session_id), peId = id(o.program_exercise_id)
    if (o.athlete_id !== me.id) throw forbidden()
    await athleteOwnsSessionAndPe(db, me, sessionId, peId)
    return out(await first(db, `INSERT INTO exercise_feedback (id, session_id, athlete_id, program_exercise_id, rir, technique_ok, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (session_id, program_exercise_id) DO UPDATE SET rir = excluded.rir, technique_ok = excluded.technique_ok, updated_at = excluded.updated_at
      RETURNING *`, uuid(), sessionId, me.id, peId, int(o.rir, 0, 5, true), bool(o.technique_ok), now()))
  },
  async updateSession(db, me, [sid, patch]) {
    const sessionId = id(sid)
    if ((await sessionAthlete(db, sessionId)) !== me.id) throw forbidden()
    return out(await patchRow(db, 'workout_sessions', sessionId, obj(patch), {
      status: (v) => oneOf(v, ['in_progress', 'completed'] as const),
      completed_at: (v) => stamp(v),
      athlete_notes: (v) => str(v ?? '', 5000),
      intensity: (v) => oneOf(v, ['hard', 'moderate', 'easy'] as const, true),
    }, true))
  },
  async deleteSession(db, me, [sid]) {
    const sessionId = id(sid)
    if ((await sessionAthlete(db, sessionId)) !== me.id) throw forbidden()
    await db.batch([
      db.prepare('DELETE FROM set_records WHERE session_id = ?').bind(sessionId),
      db.prepare('DELETE FROM exercise_feedback WHERE session_id = ?').bind(sessionId),
      db.prepare('DELETE FROM workout_sessions WHERE id = ? AND athlete_id = ?').bind(sessionId, me.id),
    ])
    return null
  },
  /** Tick a workout of the active plan as done for a week (athlete or their coach). Never touches logged sets. */
  async markDayDone(db, me, [p]) {
    const o = obj(p)
    const athleteId = id(o.athleteId), dayId = id(o.dayId)
    const week = int(o.week, 1, 52)
    if (!(await canView(db, me, athleteId))) throw forbidden()
    const prog = await first(db, `SELECT p.id FROM program_days d JOIN programs p ON p.id = d.program_id
      WHERE d.id = ? AND p.athlete_id = ? AND p.active = 1`, dayId, athleteId)
    if (!prog) throw forbidden()
    const done = await first(db, `SELECT * FROM workout_sessions WHERE athlete_id = ? AND program_day_id = ? AND week_number = ? AND status = 'completed'`, athleteId, dayId, week)
    if (done) return out(done)
    const ts = now()
    const open = await first(db, `SELECT id FROM workout_sessions WHERE athlete_id = ? AND program_day_id = ? AND week_number = ? AND status = 'in_progress'
      ORDER BY started_at DESC LIMIT 1`, athleteId, dayId, week)
    if (open) {
      await run(db, `UPDATE workout_sessions SET status = 'completed', completed_at = ?, updated_at = ? WHERE id = ?`, ts, ts, open.id)
      return out(await first(db, 'SELECT * FROM workout_sessions WHERE id = ?', open.id))
    }
    const row = {
      id: uuid(), athlete_id: athleteId, program_id: prog.id as string, program_day_id: dayId, week_number: week, status: 'completed',
      started_at: ts, completed_at: ts, athlete_notes: '', updated_at: ts, marked_by: me.id === athleteId ? 'athlete' : 'coach',
    }
    await insert(db, 'workout_sessions', row).run()
    return row
  },
  /** Undo a tick. Refused when the workout has logged sets, so recorded training is never lost. */
  async unmarkDayDone(db, me, [sid]) {
    const sessionId = id(sid)
    const a = await sessionAthlete(db, sessionId)
    if (!a || !(await canView(db, me, a))) throw forbidden()
    if (await first(db, 'SELECT 1 AS x FROM set_records WHERE session_id = ? LIMIT 1', sessionId)) throw bad('Este treino tem séries registradas e não pode ser desmarcado')
    await db.batch([
      db.prepare('DELETE FROM exercise_feedback WHERE session_id = ?').bind(sessionId),
      db.prepare('DELETE FROM workout_sessions WHERE id = ?').bind(sessionId),
    ])
    return null
  },
  async acceptLoad(db, me, [peId, kg]) {
    const pe = id(peId)
    const load = num(kg, 0, 500, false)
    const a = await peAthlete(db, pe)
    if (!a || !(await canView(db, me, a))) throw forbidden()
    await run(db, 'UPDATE program_exercises SET target_load_kg = ?, updated_at = ? WHERE id = ?', load, now(), pe)
    return null
  },

  // ---------------------------------------------------------------- body
  async addMeasurement(db, me, [r]) {
    const o = obj(r)
    if (o.athlete_id !== me.id) throw forbidden()
    const row: Row = { id: uuid(), athlete_id: me.id, created_at: now(), photo_path: await readMeasurementPhotoPath(db, me, o.photo_path), measured_on: date(o.measured_on ?? now().slice(0, 10)), notes: '' }
    for (const k of ['weight_kg', 'waist_cm', 'hip_cm', 'thigh_cm', 'chest_cm', 'arm_cm', 'notes']) row[k] = BM_SPEC[k](o[k])
    await insert(db, 'body_measurements', row).run()
    return row
  },
  async updateMeasurement(db, me, [mid, patch]) {
    const m = id(mid)
    if (!(await first(db, 'SELECT 1 AS x FROM body_measurements WHERE id = ? AND athlete_id = ?', m, me.id))) throw forbidden()
    const p = obj(patch)
    const spec = { ...BM_SPEC }
    const row = await patchRow(db, 'body_measurements', m, p, spec)
    if ('photo_path' in p) {
      const path = await readMeasurementPhotoPath(db, me, p.photo_path)
      return first(db, 'UPDATE body_measurements SET photo_path = ? WHERE id = ? RETURNING *', path, m)
    }
    return row
  },
  async deleteMeasurement(db, me, [mm], env) {
    const m = id(obj(mm).id)
    const r = await first(db, 'SELECT photo_path FROM body_measurements WHERE id = ? AND athlete_id = ?', m, me.id)
    if (!r) throw forbidden()
    if (r.photo_path && env.STORAGE) await env.STORAGE.delete(`progress-photos/${r.photo_path}`)
    await run(db, 'DELETE FROM body_measurements WHERE id = ? AND athlete_id = ?', m, me.id)
    return null
  },

  // ---------------------------------------------------------------- profile
  async updateFullName(db, me, [pid, name]) {
    if (pid !== me.id) throw forbidden()
    await run(db, 'UPDATE profiles SET full_name = ? WHERE id = ?', (str(name, 100) as string).trim(), me.id)
    return null
  },
  async updateAthleteProfile(db, me, [a, patch]) {
    const athleteId = await mustView(db, me, a)
    await patchRow(db, 'athlete_profiles', athleteId, obj(patch), ATHLETE_SPEC)
    return null
  },

  // ---------------------------------------------------------------- coach
  async addCoachNote(db, me, [r]) {
    const o = obj(r)
    const athleteId = id(o.athlete_id)
    await mustCoach(db, me, athleteId)
    const row = { id: uuid(), athlete_id: athleteId, coach_id: me.id, week_number: int(o.week_number, 1, 52, true), body: str(o.body, 5000, { min: 1 }), created_at: now() }
    await insert(db, 'coach_notes', row).run()
    return row
  },
  async deleteCoachNote(db, me, [nid]) {
    await run(db, 'DELETE FROM coach_notes WHERE id = ? AND coach_id = ?', id(nid), me.id)
    return null
  },
  async updateProgramExercise(db, me, [peId, patch]) {
    const pe = id(peId)
    await mustCoach(db, me, await peAthlete(db, pe))
    const row = await patchRow(db, 'program_exercises', pe, obj(patch), PE_SPEC, true)
    if (Number(row.reps_max) < Number(row.reps_min)) {
      await run(db, 'UPDATE program_exercises SET reps_max = reps_min WHERE id = ?', pe)
      row.reps_max = row.reps_min
    }
    return out(row)
  },
  async addProgramExercise(db, me, [r]) {
    const o = obj(r)
    const dayId = id(o.day_id)
    await mustCoach(db, me, await dayAthlete(db, dayId))
    const row: Row = { id: uuid(), day_id: dayId, updated_at: now() }
    for (const k of ['exercise_id', 'position', 'sets', 'reps_min', 'reps_max', 'per_side', 'rest_seconds', 'target_load_kg', 'coach_notes', 'set_loads']) row[k] = PE_SPEC[k](o[k])
    row.athlete_change = null; row.original_exercise_id = null
    if (Number(row.reps_max) < Number(row.reps_min)) row.reps_max = row.reps_min
    await insert(db, 'program_exercises', row).run()
    return out(row)
  },
  /** Coach sets the order of a day's exercises in one go (ids in the new order). */
  async reorderDay(db, me, [did, ids]) {
    const dayId = id(did)
    await mustCoach(db, me, await dayAthlete(db, dayId))
    if (!Array.isArray(ids) || ids.length > 60) throw bad('Ordem inválida')
    const want = ids.map(id)
    const have = (await all(db, 'SELECT id FROM program_exercises WHERE day_id = ? AND removed_at IS NULL', dayId)).map((r) => r.id as string)
    if (want.length !== have.length || new Set(want).size !== want.length || want.some((x) => !have.includes(x))) throw bad('Ordem inválida')
    const t = now()
    await db.batch(want.map((x, i) => db.prepare('UPDATE program_exercises SET position = ?, updated_at = ? WHERE id = ?').bind(i + 1, t, x)))
    return null
  },
  async deleteProgramExercise(db, me, [peId]) {
    const pe = id(peId)
    await mustCoach(db, me, await peAthlete(db, pe))
    await removePe(db, pe)
    return null
  },
  async updateProgramDay(db, me, [did, patch]) {
    const dayId = id(did)
    await mustCoach(db, me, await dayAthlete(db, dayId))
    await patchRow(db, 'program_days', dayId, obj(patch), {
      name: (v) => (str(v, 100, { min: 1 }) as string).trim(),
      focus: (v) => str(v ?? '', 200),
      weekday: (v) => int(v, 0, 6),
    })
    return null
  },
  async updateProgram(db, me, [pid, patch]) {
    const programId = id(pid)
    await mustCoach(db, me, await programAthlete(db, programId))
    await patchRow(db, 'programs', programId, obj(patch), {
      name: (v) => (str(v, 200, { min: 1 }) as string).trim(),
      start_date: date,
    })
    return null
  },
  async coachResetPassword(db, me, [a]) {
    const athleteId = id(a)
    await mustCoach(db, me, athleteId)
    const pw = tempPassword()
    await db.batch([
      db.prepare('UPDATE users SET pass_hash = ?, must_change = 1 WHERE id = ?').bind(await hashPassword(pw), athleteId),
      db.prepare('DELETE FROM auth_sessions WHERE user_id = ?').bind(athleteId),
    ])
    return pw
  },

  // ---------------------------------------------------------------- menstrual cycle (opt-in)
  /** Client: own cycle. Coach: only when the client tracks it and chose to share it. */
  async getCycle(db, me, [a]) {
    const athleteId = id(a)
    const st = await first(db, 'SELECT tracking, cycle_length, period_length, contraception, share, updated_at FROM cycle_settings WHERE athlete_id = ?', athleteId)
    if (athleteId !== me.id) {
      if (!(await isCoachOf(db, me, athleteId))) throw forbidden()
      if (!st || !st.tracking || !st.share) return null
    }
    if (!st) return null
    const periods = await all(db, 'SELECT id, start_date, end_date FROM cycle_periods WHERE athlete_id = ? ORDER BY start_date DESC LIMIT 24', athleteId)
    return { settings: { ...st, tracking: Boolean(st.tracking), share: Boolean(st.share) }, periods }
  },
  async saveCycleSettings(db, me, [p]) {
    if (me.role !== 'athlete') throw forbidden()
    const o = obj(p)
    const row = {
      tracking: bool(o.tracking), cycle_length: int(o.cycle_length ?? 28, 21, 45), period_length: int(o.period_length ?? 5, 2, 10),
      contraception: oneOf(o.contraception, ['none', 'pill', 'hormonal_iud', 'copper_iud', 'implant', 'other'] as const, true), share: bool(o.share ?? true),
    }
    await run(db, `INSERT INTO cycle_settings (athlete_id, tracking, cycle_length, period_length, contraception, share, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (athlete_id) DO UPDATE SET tracking = excluded.tracking, cycle_length = excluded.cycle_length, period_length = excluded.period_length,
      contraception = excluded.contraception, share = excluded.share, updated_at = excluded.updated_at`,
      me.id, row.tracking, row.cycle_length, row.period_length, row.contraception, row.share, now())
    return null
  },
  async logPeriod(db, me, [start, end]) {
    if (me.role !== 'athlete') throw forbidden()
    const sd = date(start)
    if (sd > now().slice(0, 10)) throw bad('A data não pode ser no futuro')
    const ed = end == null || end === '' ? null : date(end)
    if (ed && ed < sd) throw bad('Data final antes do início')
    const r = await first(db, `INSERT INTO cycle_periods (id, athlete_id, start_date, end_date, created_at) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT (athlete_id, start_date) DO UPDATE SET end_date = excluded.end_date RETURNING id, start_date, end_date`, uuid(), me.id, sd, ed, now())
    return r
  },
  async deletePeriod(db, me, [pid]) {
    await run(db, 'DELETE FROM cycle_periods WHERE id = ? AND athlete_id = ?', id(pid), me.id)
    return null
  },

  // ---------------------------------------------------------------- initial questionnaire
  async getIntake(db, me, [a]) {
    const athleteId = await mustView(db, me, a)
    const r = await first(db, 'SELECT answers, completed_at, updated_at FROM intake_forms WHERE athlete_id = ?', athleteId)
    return r ? { answers: JSON.parse(r.answers as string), completed_at: r.completed_at, updated_at: r.updated_at } : null
  },
  /** Client saves the questionnaire; key answers are copied to the profile (+ first weight). */
  async saveIntake(db, me, [ans]) {
    if (me.role !== 'athlete') throw forbidden()
    const a = obj(ans)
    const raw = JSON.stringify(a)
    if (raw.length > 20000) throw bad('Respostas muito longas')
    const age = int(a.age, 12, 100), height = num(a.height_cm, 100, 230, false), weight = num(a.weight_kg, 30, 300, false)
    const goalType = oneOf(a.goal_type, ['lose_fat', 'gain_muscle', 'recomp', 'performance'] as const, true)
    const exp = oneOf(a.experience, ['none', 'lt6m', '6to24m', 'gt2y'] as const)
    const level = { none: 'Iniciante (nunca treinou)', lt6m: 'Iniciante (< 6 meses)', '6to24m': 'Intermediário (6 meses a 2 anos)', gt2y: 'Avançado (> 2 anos)' }[exp as string]
    const areas = Array.isArray(a.injury_areas) ? (a.injury_areas as unknown[]).filter((x) => typeof x === 'string').slice(0, 10) as string[] : []
    const AREA: Record<string, string> = { knee: 'joelho', lower_back: 'lombar', shoulder: 'ombro', hip: 'quadril', neck: 'pescoço', wrist_elbow: 'punho/cotovelo', ankle: 'tornozelo', other: 'outro' }
    const injDetail = typeof a.injury_detail === 'string' ? a.injury_detail.slice(0, 500) : ''
    const injuries = a.injuries === 'yes' ? [areas.map((k) => AREA[k] ?? k).join(', '), injDetail].filter(Boolean).join(' — ') : 'Nenhuma relatada'
    const goal = typeof a.goal_3m === 'string' ? a.goal_3m.slice(0, 500) : null
    const ts = now()
    const stmts: Stmt[] = [
      db.prepare(`INSERT INTO intake_forms (athlete_id, answers, completed_at, updated_at) VALUES (?, ?, ?, ?)
        ON CONFLICT (athlete_id) DO UPDATE SET answers = excluded.answers, updated_at = excluded.updated_at`).bind(me.id, raw, ts, ts),
      db.prepare('UPDATE athlete_profiles SET age = ?, height_cm = ?, goal_type = ?, training_level = ?, injuries = ?, goal = ? WHERE id = ?')
        .bind(age, height, goalType, level, injuries.slice(0, 2000), goal, me.id),
    ]
    if (!(await first(db, 'SELECT 1 AS x FROM body_measurements WHERE athlete_id = ? LIMIT 1', me.id))) {
      stmts.push(insert(db, 'body_measurements', { id: uuid(), athlete_id: me.id, measured_on: ts.slice(0, 10), weight_kg: weight, notes: 'Questionário inicial', created_at: ts }))
    }
    await db.batch(stmts)
    return first(db, 'SELECT completed_at, updated_at FROM intake_forms WHERE athlete_id = ?', me.id)
  },

  /** Coach: contact + account info of one of their clients. */
  async getClientOverview(db, me, [a]) {
    const athleteId = id(a)
    await mustCoach(db, me, athleteId)
    const u = await first(db, 'SELECT email, created_at FROM users WHERE id = ?', athleteId)
    return { email: (u?.email as string) ?? null, joined_at: (u?.created_at as string) ?? null }
  },

  // ---------------------------------------------------------------- program templates
  async getDefaultTemplate(db, me) {
    if (me.role !== 'coach') throw forbidden()
    const r = await first(db, 'SELECT default_template FROM coach_settings WHERE coach_id = ?', me.id)
    return (r?.default_template as string) ?? DEFAULT_TEMPLATE
  },
  async setDefaultTemplate(db, me, [t]) {
    if (me.role !== 'coach') throw forbidden()
    const tid = templateId(t)
    await run(db, `INSERT INTO coach_settings (coach_id, default_template) VALUES (?, ?)
      ON CONFLICT (coach_id) DO UPDATE SET default_template = excluded.default_template`, me.id, tid)
    return tid
  },
  /** Replace a client's plan with a template — only while no workout was logged on it. */
  async applyProgramTemplate(db, me, [a, t]) {
    const athleteId = id(a), tid = templateId(t)
    await mustCoach(db, me, athleteId)
    const prog = await first(db, 'SELECT id FROM programs WHERE athlete_id = ? AND active = 1', athleteId)
    if (prog && await first(db, "SELECT 1 AS x FROM workout_sessions WHERE program_id = ? AND status = 'in_progress' LIMIT 1", prog.id)) {
      throw bad('PROGRAM_IN_PROGRESS')
    }
    const used = prog ? await first(db, 'SELECT 1 AS x FROM workout_sessions WHERE program_id = ? LIMIT 1', prog.id) : null
    // unused plan: replace it; plan with workouts: archive it (history stays) and start the new one this week
    await db.batch([
      ...(prog && !used ? [db.prepare('DELETE FROM programs WHERE id = ?').bind(prog.id)] : []),
      ...defaultProgramStatements(db, athleteId, tid),
    ])
    return tid
  },

  /**
   * Bring every active plan of my clients to the HYBRID standard (8 exercises per workout).
   * dryRun = true only reports what would change. Plans with a workout in progress are skipped.
   */
  async standardizePlans(db, me, [dry]) {
    if (me.role !== 'coach') throw forbidden()
    const dryRun = dry !== false
    const custom = new Map((await all(db, 'SELECT id, data FROM custom_exercises WHERE coach_id = ?', me.id))
      .map((r) => { try { return [r.id as string, String(JSON.parse(r.data as string).category ?? '')] as const } catch { return [r.id as string, ''] as const } }))
    const athletes = await all(db, `SELECT a.id, p.full_name, pr.id AS program_id, pr.name AS program_name FROM athlete_profiles a
      JOIN profiles p ON p.id = a.id JOIN programs pr ON pr.athlete_id = a.id AND pr.active = 1
      WHERE a.coach_id = ? ORDER BY p.full_name`, me.id)
    const report: Row[] = []
    const ts = now()
    for (const a of athletes) {
      const programId = a.program_id as string
      const busy = !!(await first(db, "SELECT 1 AS x FROM workout_sessions WHERE program_id = ? AND status = 'in_progress' LIMIT 1", programId))
      const days = await all(db, 'SELECT * FROM program_days WHERE program_id = ? ORDER BY position', programId)
      const pes = await all(db, `SELECT pe.* FROM program_exercises pe JOIN program_days d ON d.id = pe.day_id
        WHERE d.program_id = ? AND pe.removed_at IS NULL`, programId)
      const logged = new Set((await all(db, `SELECT DISTINCT s.program_exercise_id AS pe FROM set_records s JOIN program_exercises pe ON pe.id = s.program_exercise_id
        JOIN program_days d ON d.id = pe.day_id WHERE d.program_id = ?`, programId)).map((r) => r.pe as string))
      const plans = days.map((d) => planDay(d, pes.filter((p) => p.day_id === d.id), logged, custom)).filter((x): x is DayPlan => !!x)
      const status = !plans.length ? 'ok' : busy ? 'in_progress' : dryRun ? 'pending' : 'updated'
      report.push({
        athleteId: a.id, name: a.full_name, program: a.program_name, status,
        days: plans.map((p) => ({ dayId: p.dayId, name: p.name, before: p.before, add: p.add.map((e) => e.slug), remove: p.remove.map((r) => r.exerciseId) })),
      })
      if (dryRun || busy || !plans.length) continue
      const stmts: Stmt[] = []
      for (const p of plans) {
        for (const r of p.remove) {
          stmts.push(r.logged
            ? db.prepare('UPDATE program_exercises SET removed_at = ?, updated_at = ? WHERE id = ?').bind(ts, ts, r.id)
            : db.prepare('DELETE FROM program_exercises WHERE id = ?').bind(r.id))
        }
        for (const k of p.keep) {
          stmts.push(k.cardio
            ? db.prepare('UPDATE program_exercises SET position = ?, sets = 1, reps_min = ?, reps_max = ?, per_side = 0, updated_at = ? WHERE id = ?').bind(k.position, CARDIO_MIN, CARDIO_MIN, ts, k.id)
            : db.prepare('UPDATE program_exercises SET position = ?, updated_at = ? WHERE id = ?').bind(k.position, ts, k.id))
        }
        for (const e of p.add) {
          stmts.push(insert(db, 'program_exercises', {
            id: uuid(), day_id: p.dayId, exercise_id: e.slug, position: e.position, sets: e.sets, reps_min: e.reps_min, reps_max: e.reps_max,
            per_side: e.per_side ? 1 : 0, rest_seconds: e.rest_seconds, target_load_kg: null, coach_notes: '', updated_at: ts,
          }))
        }
      }
      await db.batch(stmts)
    }
    return report
  },

  // ---------------------------------------------------------------- coach exercise videos
  /** Videos of my coach (or mine, if I am the coach) — optionally for one exercise. */
  async listExerciseVideos(db, me, [ex]) {
    const coachId = await videoOwner(db, me)
    if (!coachId) return []
    const rows = ex == null
      ? await all(db, 'SELECT * FROM exercise_videos WHERE coach_id = ? ORDER BY created_at', coachId)
      : await all(db, 'SELECT * FROM exercise_videos WHERE coach_id = ? AND exercise_id = ? ORDER BY created_at', coachId, exerciseId(ex))
    return rows.map(videoOut)
  },
  async addYoutubeVideo(db, me, [ex, link, title]) {
    if (me.role !== 'coach') throw forbidden()
    const yt = youtubeId(str(link, 500) as string)
    if (!yt) throw bad('Link do YouTube inválido')
    const row = { id: uuid(), coach_id: me.id, exercise_id: exerciseId(ex), kind: 'youtube', ref: yt, title: (str(title ?? '', 120) as string).trim(), created_at: now() }
    await insert(db, 'exercise_videos', row).run()
    return videoOut(row)
  },
  async deleteExerciseVideo(db, me, [vid], env) {
    const v = await first(db, 'SELECT * FROM exercise_videos WHERE id = ? AND coach_id = ?', id(vid), me.id)
    if (!v) throw forbidden()
    if (v.kind === 'upload' && env.STORAGE) await env.STORAGE.delete(`exercise-videos/${v.ref}`)
    await run(db, 'DELETE FROM exercise_videos WHERE id = ?', v.id)
    return null
  },

  // ---------------------------------------------------------------- athlete plan changes
  async athleteSwapExercise(db, me, [peId, exId]) {
    const pe = id(peId), ex = exerciseId(exId)
    if ((await peAthlete(db, pe)) !== me.id) throw forbidden()
    const r = (await first(db, 'SELECT * FROM program_exercises WHERE id = ?', pe)) as Row
    const original = (r.original_exercise_id as string | null) ?? (r.exercise_id as string)
    let change: string | null, orig: string | null
    if (r.athlete_change === 'added') { change = 'added'; orig = null }
    else if (original === ex) { change = null; orig = null }
    else { change = 'swapped'; orig = original }
    return out(await first(db, `UPDATE program_exercises SET exercise_id = ?, target_load_kg = NULL, original_exercise_id = ?, athlete_change = ?, updated_at = ?
      WHERE id = ? RETURNING *`, ex, orig, change, now(), pe))
  },
  async athleteAddExercise(db, me, [did, exId]) {
    const dayId = id(did), ex = exerciseId(exId)
    if ((await dayAthlete(db, dayId)) !== me.id) throw forbidden()
    const c = await first(db, "SELECT count(*) AS n, (SELECT coalesce(max(position), 0) FROM program_exercises WHERE day_id = ?) AS maxpos FROM program_exercises WHERE day_id = ? AND athlete_change = 'added' AND removed_at IS NULL", dayId, dayId)
    if (Number(c?.n ?? 0) >= 6) throw bad('Limite de exercícios adicionados atingido')
    const row = { id: uuid(), day_id: dayId, exercise_id: ex, position: Number(c?.maxpos ?? 0) + 1, sets: 3, reps_min: 10, reps_max: 12, per_side: 0, rest_seconds: 90, target_load_kg: null, coach_notes: '', athlete_change: 'added', original_exercise_id: null, updated_at: now() }
    // the cardio finisher stays last: an added exercise takes its place and the cardio moves down one
    const lastPe = await first(db, 'SELECT id, exercise_id, position FROM program_exercises WHERE day_id = ? AND removed_at IS NULL ORDER BY position DESC LIMIT 1', dayId)
    if (lastPe && EXERCISE_CATEGORY[lastPe.exercise_id as string] === 'cardio' && EXERCISE_CATEGORY[ex] !== 'cardio') {
      row.position = Number(lastPe.position)
      await run(db, 'UPDATE program_exercises SET position = ?, updated_at = ? WHERE id = ?', Number(c?.maxpos ?? 0) + 1, now(), lastPe.id)
    }
    await insert(db, 'program_exercises', row).run()
    return out(row)
  },
  async athleteRemoveAddedExercise(db, me, [peId]) {
    const pe = id(peId)
    if ((await peAthlete(db, pe)) !== me.id) throw forbidden()
    if (await first(db, "SELECT 1 AS x FROM program_exercises WHERE id = ? AND athlete_change = 'added'", pe)) await removePe(db, pe)
    return null
  },
  async acknowledgeAthleteChange(db, me, [peId]) {
    const pe = id(peId)
    await mustCoach(db, me, await peAthlete(db, pe))
    await run(db, 'UPDATE program_exercises SET athlete_change = NULL, original_exercise_id = NULL, updated_at = ? WHERE id = ?', now(), pe)
    return null
  },

  // ---------------------------------------------------------------- chat & board
  async listMessages(db, me, [a]) {
    const athleteId = await mustView(db, me, a)
    return all(db, 'SELECT id, athlete_id, sender, body, created_at, read_at FROM messages WHERE athlete_id = ? ORDER BY created_at', athleteId)
  },
  async sendMessage(db, me, [a, sender, body]) {
    const athleteId = id(a)
    const s = oneOf(sender, ['coach', 'athlete'] as const) as string
    if (s === 'athlete' ? athleteId !== me.id : !(await isCoachOf(db, me, athleteId))) throw forbidden()
    const text = (str(body, 8000) as string).trim().slice(0, 4000)
    if (!text) throw bad('Mensagem vazia')
    const row = { id: uuid(), athlete_id: athleteId, sender: s, sender_id: me.id, body: text, created_at: now(), read_at: null }
    await insert(db, 'messages', row).run()
    const { sender_id: _s, ...pub } = row
    return pub
  },
  async markMessagesRead(db, me, [a, _reader, msgs]) {
    const athleteId = await mustView(db, me, a)
    if (!Array.isArray(msgs)) throw bad('Dados inválidos')
    const ids = msgs.slice(0, 500).map((m) => id(obj(m).id))
    const ts = now()
    if (ids.length) {
      await db.batch(ids.map((mid) => db.prepare('UPDATE messages SET read_at = ? WHERE id = ? AND athlete_id = ? AND sender_id <> ? AND read_at IS NULL').bind(ts, mid, athleteId, me.id)))
    }
    return null
  },
  async listAnnouncements(db, me) {
    const coachId = me.role === 'coach' ? me.id : ((await first(db, 'SELECT coach_id FROM athlete_profiles WHERE id = ?', me.id))?.coach_id as string | null)
    if (!coachId) return []
    return outAll(await all(db, 'SELECT id, title, body, pinned, created_at FROM announcements WHERE coach_id = ? ORDER BY pinned DESC, created_at DESC', coachId))
  },
  async addAnnouncement(db, me, [r]) {
    if (me.role !== 'coach') throw forbidden()
    const o = obj(r)
    const row = { id: uuid(), coach_id: me.id, title: (str(o.title, 200) as string).trim(), body: (str(o.body ?? '', 5000) as string).trim(), pinned: bool(o.pinned ?? false), created_at: now() }
    if (!row.title) throw bad('Título obrigatório')
    await insert(db, 'announcements', row).run()
    return { id: row.id, title: row.title, body: row.body, pinned: Boolean(row.pinned), created_at: row.created_at }
  },
  async deleteAnnouncement(db, me, [aid]) {
    await run(db, 'DELETE FROM announcements WHERE id = ? AND coach_id = ?', id(aid), me.id)
    return null
  },

  // ---------------------------------------------------------------- water
  async setWater(db, me, [a, day, ml]) {
    if (a !== me.id) throw forbidden()
    const amount = Math.max(0, Math.min(10000, Math.round(num(ml, -100000, 100000, false) as number)))
    return first(db, `INSERT INTO water_logs (id, athlete_id, day, ml, updated_at) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT (athlete_id, day) DO UPDATE SET ml = excluded.ml, updated_at = excluded.updated_at RETURNING *`, uuid(), me.id, date(day), amount, now())
  },

  // ---------------------------------------------------------------- invites
  async getInviteCode(db, me) { return coachInviteCode(db, me, false) },
  async resetInviteCode(db, me) { return coachInviteCode(db, me, true) },
  async joinCoach(db, me, [code]) {
    const c = (str(code, 40) as string).trim().toLowerCase()
    if (me.role !== 'athlete') return false
    if (!(await first(db, 'SELECT 1 AS x FROM athlete_profiles WHERE id = ? AND coach_id IS NULL', me.id))) return false
    let res: { coachId: string; personal: boolean }
    try { res = await resolveInvite(db, c, me.id) } catch { return false }
    const r = await run(db, 'UPDATE athlete_profiles SET coach_id = ? WHERE id = ? AND coach_id IS NULL', res.coachId, me.id)
    return (r.meta?.changes ?? 0) > 0
  },

  // ---------------------------------------------------------------- personal invites & client accounts
  async listInvites(db, me) {
    if (me.role !== 'coach') throw forbidden()
    return all(db, `SELECT i.code, i.name, i.created_at, i.used_at, p.full_name AS used_by_name FROM invites i
      LEFT JOIN profiles p ON p.id = i.used_by WHERE i.coach_id = ? ORDER BY i.created_at DESC LIMIT 100`, me.id)
  },
  async createInvite(db, me, [name]) {
    if (me.role !== 'coach') throw forbidden()
    const n = (str(name ?? '', 100) as string).trim()
    if (!n) throw bad('Informe o nome da pessoa')
    const row = { code: hex(randomBytes(8)), coach_id: me.id, name: n, created_at: now(), used_by: null, used_at: null }
    await insert(db, 'invites', row).run()
    return { code: row.code, name: row.name, created_at: row.created_at, used_at: null, used_by_name: null }
  },
  async revokeInvite(db, me, [code]) {
    await run(db, 'DELETE FROM invites WHERE code = ? AND coach_id = ? AND used_by IS NULL', str(code, 40), me.id)
    return null
  },
  async getGeneralLink(db, me) {
    if (me.role !== 'coach') throw forbidden()
    return { enabled: await generalLinkEnabled(db, me.id), code: await coachInviteCode(db, me, false) }
  },
  async setGeneralLink(db, me, [enabled]) {
    if (me.role !== 'coach') throw forbidden()
    const on = bool(enabled)
    await run(db, `INSERT INTO coach_settings (coach_id, general_link) VALUES (?, ?)
      ON CONFLICT (coach_id) DO UPDATE SET general_link = excluded.general_link`, me.id, on)
    return Boolean(on)
  },
  async setClientFrozen(db, me, [a, frozen]) {
    const athleteId = id(a)
    await mustCoach(db, me, athleteId)
    const at = bool(frozen) ? now() : null
    await run(db, 'UPDATE athlete_profiles SET frozen_at = ? WHERE id = ?', at, athleteId)
    return at
  },
  /** Permanently deletes a client's account and all their data (workouts, photos, chat…). */
  // ---------------------------------------------------------------- coach's own exercises
  /** My coach's (or my own) exercises and the ids hidden from the library. */
  async listCustomExercises(db, me) {
    const coachId = await videoOwner(db, me)
    if (!coachId) return { exercises: [], hidden: [] }
    const [rows, hidden] = await Promise.all([
      all(db, 'SELECT * FROM custom_exercises WHERE coach_id = ? ORDER BY created_at', coachId),
      all(db, 'SELECT exercise_id FROM hidden_exercises WHERE coach_id = ?', coachId),
    ])
    return { exercises: rows.map(customOut), hidden: hidden.map((h) => h.exercise_id) }
  },
  async saveCustomExercise(db, me, [exId, data], env) {
    if (me.role !== 'coach') throw forbidden()
    const d = customData(me, obj(data))
    if (exId == null) {
      const n = await first(db, 'SELECT count(*) AS n FROM custom_exercises WHERE coach_id = ?', me.id)
      if (Number(n?.n ?? 0) >= 500) throw bad('Limite de exercícios atingido')
      const row = { id: `c-${uuid()}`, coach_id: me.id, data: JSON.stringify(d), created_at: now(), updated_at: now() }
      await insert(db, 'custom_exercises', row).run()
      return customOut(row)
    }
    const cid = exerciseId(exId)
    const old = await first(db, 'SELECT * FROM custom_exercises WHERE id = ? AND coach_id = ?', cid, me.id)
    if (!old) throw forbidden()
    const prev = JSON.parse(old.data as string) as { images?: string[] }
    if (env.STORAGE) for (const img of prev.images ?? []) if (!d.images.includes(img)) await env.STORAGE.delete(`exercise-images/${img}`)
    await run(db, 'UPDATE custom_exercises SET data = ?, updated_at = ? WHERE id = ?', JSON.stringify(d), now(), cid)
    return customOut({ ...old, data: JSON.stringify(d) })
  },
  /** Deletes my exercise; if any client already used it, it is only hidden so history stays intact. */
  async deleteCustomExercise(db, me, [exId], env) {
    if (me.role !== 'coach') throw forbidden()
    const cid = exerciseId(exId)
    const old = await first(db, 'SELECT * FROM custom_exercises WHERE id = ? AND coach_id = ?', cid, me.id)
    if (!old) throw forbidden()
    const used = await first(db, `SELECT 1 AS x FROM program_exercises WHERE exercise_id = ? OR original_exercise_id = ?
      UNION SELECT 1 FROM set_records WHERE exercise_id = ? LIMIT 1`, cid, cid, cid)
    if (used) {
      await run(db, 'INSERT OR IGNORE INTO hidden_exercises (coach_id, exercise_id, created_at) VALUES (?, ?, ?)', me.id, cid, now())
      return 'hidden'
    }
    const prev = JSON.parse(old.data as string) as { images?: string[] }
    if (env.STORAGE) {
      for (const img of prev.images ?? []) await env.STORAGE.delete(`exercise-images/${img}`)
      const vids = await all(db, "SELECT ref FROM exercise_videos WHERE coach_id = ? AND exercise_id = ? AND kind = 'upload'", me.id, cid)
      for (const v of vids) await env.STORAGE.delete(`exercise-videos/${v.ref}`)
    }
    await db.batch([
      db.prepare('DELETE FROM exercise_videos WHERE coach_id = ? AND exercise_id = ?').bind(me.id, cid),
      db.prepare('DELETE FROM hidden_exercises WHERE coach_id = ? AND exercise_id = ?').bind(me.id, cid),
      db.prepare('DELETE FROM custom_exercises WHERE id = ?').bind(cid),
    ])
    return 'deleted'
  },
  async setExerciseHidden(db, me, [exId, hidden]) {
    if (me.role !== 'coach') throw forbidden()
    const ex = exerciseId(exId)
    if (CUSTOM_ID.test(ex) && !(await first(db, 'SELECT 1 AS x FROM custom_exercises WHERE id = ? AND coach_id = ?', ex, me.id))) throw forbidden()
    if (bool(hidden)) await run(db, 'INSERT OR IGNORE INTO hidden_exercises (coach_id, exercise_id, created_at) VALUES (?, ?, ?)', me.id, ex, now())
    else await run(db, 'DELETE FROM hidden_exercises WHERE coach_id = ? AND exercise_id = ?', me.id, ex)
    return null
  },

  async deleteClient(db, me, [a], env) {
    const athleteId = id(a)
    await mustCoach(db, me, athleteId)
    if (env.STORAGE) {
      const photos = await all(db, 'SELECT photo_path FROM body_measurements WHERE athlete_id = ? AND photo_path IS NOT NULL', athleteId)
      for (const p of photos) await env.STORAGE.delete(`progress-photos/${p.photo_path}`)
    }
    await run(db, 'DELETE FROM users WHERE id = ?', athleteId) // cascades to profile, plan, workouts, chat, check-ins…
    return null
  },
}

/** Public: what an invite link is (shown on the sign-up screen). */
async function inviteInfo(db: Db, code: string) {
  if (!/^[0-9a-f]{10,16}$/.test(code)) return { valid: false }
  const p = await first(db, `SELECT i.name, i.used_by, c.full_name AS coach FROM invites i JOIN profiles c ON c.id = i.coach_id WHERE i.code = ?`, code)
  if (p) return p.used_by ? { valid: false, used: true } : { valid: true, personal: true, name: p.name, coach: p.coach }
  const g = await first(db, "SELECT id, full_name FROM profiles WHERE invite_code = ? AND role = 'coach'", code)
  if (g && await generalLinkEnabled(db, g.id as string)) return { valid: true, personal: false, coach: g.full_name }
  return { valid: false }
}

// ------------------------------------------------------------------ videos

async function videoOwner(db: Db, me: Me): Promise<string | null> {
  if (me.role === 'coach') return me.id
  return ((await first(db, 'SELECT coach_id FROM athlete_profiles WHERE id = ?', me.id))?.coach_id as string) ?? null
}
function videoOut(r: Row) {
  return {
    id: r.id, exercise_id: r.exercise_id, kind: r.kind, title: r.title, created_at: r.created_at,
    url: r.kind === 'youtube' ? `https://www.youtube-nocookie.com/embed/${r.ref}` : `/api/video?path=${encodeURIComponent(r.ref as string)}`,
    youtube_id: r.kind === 'youtube' ? r.ref : null,
  }
}
/** Accepts youtu.be/ID, youtube.com/watch?v=ID, /shorts/ID, /embed/ID, /live/ID. */
export function youtubeId(link: string): string | null {
  let u: URL
  try { u = new URL(link.trim().startsWith('http') ? link.trim() : `https://${link.trim()}`) } catch { return null }
  const host = u.hostname.replace(/^www\.|^m\./, '')
  let idv: string | null = null
  if (host === 'youtu.be') idv = u.pathname.slice(1).split('/')[0]
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com' || host === 'music.youtube.com') {
    idv = u.searchParams.get('v') ?? (/^\/(shorts|embed|live|v)\/([^/?#]+)/.exec(u.pathname)?.[2] ?? null)
  }
  return idv && /^[A-Za-z0-9_-]{11}$/.test(idv) ? idv : null
}

async function uploadVideo(db: Db, me: Me, req: Request, url: URL, env: HsEnv) {
  if (me.role !== 'coach') throw forbidden()
  if (!env.STORAGE) throw new HttpError(503, 'Armazenamento indisponível')
  const ex = exerciseId(url.searchParams.get('exercise'))
  const title = (str(url.searchParams.get('title') ?? '', 120) as string).trim()
  const type = (req.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase()
  const ext = VIDEO_TYPES[type]
  if (!ext) throw bad('Formato de vídeo não suportado (use MP4 ou MOV)')
  const len = Number(req.headers.get('content-length') ?? 0)
  if (!len) throw bad('Arquivo vazio')
  if (len > MAX_VIDEO) throw bad('Vídeo muito grande (máx. 95 MB). Grave mais curto ou use um link do YouTube.')
  if (!req.body) throw bad('Arquivo ausente')
  const ref = `${me.id}/${uuid()}.${ext}`
  await env.STORAGE.put(`exercise-videos/${ref}`, req.body, { httpMetadata: { contentType: type } })
  const row = { id: uuid(), coach_id: me.id, exercise_id: ex, kind: 'upload', ref, title, created_at: now() }
  await insert(db, 'exercise_videos', row).run()
  return videoOut(row)
}

/** Streams a coach video; supports Range requests (required by iPhone Safari). */
async function readVideo(db: Db, me: Me, req: Request, url: URL, env: HsEnv) {
  const path = url.searchParams.get('path') ?? ''
  const m = /^([0-9a-f-]{36})\/[0-9a-f-]{36}\.(mp4|mov|webm|3gp|m4v)$/.exec(path)
  if (!m) throw bad('Caminho inválido')
  if ((await videoOwner(db, me)) !== m[1]) throw forbidden()
  if (!env.STORAGE) throw new HttpError(404, 'Vídeo não encontrado')
  const key = `exercise-videos/${path}`
  const head = await env.STORAGE.head(key)
  if (!head) throw new HttpError(404, 'Vídeo não encontrado')
  const size = head.size
  const type = head.httpMetadata?.contentType ?? 'video/mp4'
  const base = { 'content-type': type, 'accept-ranges': 'bytes', 'cache-control': 'private, max-age=3600' }
  const r = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get('range') ?? '')
  if (r && (r[1] || r[2])) {
    let start: number, end: number
    if (r[1] === '') { const n = Number(r[2]); start = Math.max(0, size - n); end = size - 1 }
    else { start = Number(r[1]); end = r[2] ? Math.min(Number(r[2]), size - 1) : size - 1 }
    if (start >= size || start > end) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${size}` } })
    const obj = await env.STORAGE.get(key, { range: { offset: start, length: end - start + 1 } })
    if (!obj?.body) throw new HttpError(404, 'Vídeo não encontrado')
    return new Response(obj.body, { status: 206, headers: { ...base, 'content-range': `bytes ${start}-${end}/${size}`, 'content-length': String(end - start + 1) } })
  }
  const obj = await env.STORAGE.get(key)
  if (!obj?.body) throw new HttpError(404, 'Vídeo não encontrado')
  return new Response(obj.body, { headers: { ...base, 'content-length': String(size) } })
}

// ------------------------------------------------------------------ custom exercises

const IMG_REF = /^([0-9a-f-]{36})\/[0-9a-f-]{36}\.(jpg|png|webp|heic|heif)$/
function customData(me: Me, o: Row) {
  const name_pt = (str(o.name_pt, 80) as string).trim()
  if (name_pt.length < 2) throw bad('Dê um nome ao exercício')
  const images = strList(o.images, 2, 200)
  for (const i of images) if (IMG_REF.exec(i)?.[1] !== me.id) throw bad('Imagem inválida')
  return {
    name_pt,
    name_en: (str(o.name_en ?? '', 80) as string).trim(),
    category: oneOf(o.category, ['gym', 'bodyweight', 'functional', 'home', 'mobility', 'cardio'] as const),
    equipment: (str(o.equipment ?? '', 60) as string).trim(),
    tracking: oneOf(o.tracking, ['weight', 'bodyweight', 'time'] as const),
    load_increment_kg: num(o.load_increment_kg ?? 2.5, 0, 20, false),
    muscles_primary: strList(o.muscles_primary, 6, 40),
    muscles_secondary: strList(o.muscles_secondary, 8, 40),
    description: (str(o.description ?? '', 1500) as string).trim(),
    technique: strList(o.technique, 12, 300),
    common_mistakes: strList(o.common_mistakes, 12, 300),
    images,
  }
}
function customOut(r: Row) {
  const d = JSON.parse(r.data as string) as ReturnType<typeof customData>
  return {
    ...d, id: r.id, slug: r.id, name_en: d.name_en || d.name_pt, custom: true, image_is_illustration: false,
    image_refs: d.images, images: d.images.map((i) => `/api/exercise-image?path=${encodeURIComponent(i)}`),
    created_at: r.created_at, updated_at: r.updated_at,
  }
}

/** Checks size and magic bytes of an uploaded image; returns its bytes, type and extension. */
async function readImageUpload(req: Request) {
  const len = Number(req.headers.get('content-length') ?? 0)
  if (len > MAX_PHOTO + 64 * 1024) throw bad('Foto muito grande (máx. 10 MB)')
  const form = await req.formData()
  const file = form.get('file')
  if (!file || typeof file === 'string') throw bad('Arquivo ausente')
  const f = file as File
  const ext = PHOTO_TYPES[f.type]
  if (!ext) throw bad('Formato de imagem não suportado')
  if (f.size > MAX_PHOTO) throw bad('Foto muito grande (máx. 10 MB)')
  const bytes = await f.arrayBuffer()
  const head = new Uint8Array(bytes.slice(0, 12))
  const isJpeg = head[0] === 0xff && head[1] === 0xd8
  const isPng = head[0] === 0x89 && head[1] === 0x50
  const isWebp = head[8] === 0x57 && head[9] === 0x45 && head[10] === 0x42 && head[11] === 0x50
  const isHeic = head[4] === 0x66 && head[5] === 0x74 && head[6] === 0x79 && head[7] === 0x70
  if (!(isJpeg || isPng || isWebp || isHeic)) throw bad('Arquivo não é uma imagem')
  return { bytes, type: f.type, ext }
}

async function uploadExerciseImage(db: Db, me: Me, req: Request, env: HsEnv) {
  if (me.role !== 'coach') throw forbidden()
  if (!env.STORAGE) throw new HttpError(503, 'Armazenamento indisponível')
  const { bytes, type, ext } = await readImageUpload(req)
  const path = `${me.id}/${uuid()}.${ext}`
  await env.STORAGE.put(`exercise-images/${path}`, bytes, { httpMetadata: { contentType: type } })
  return path
}

async function readExerciseImage(db: Db, me: Me, url: URL, env: HsEnv) {
  const path = url.searchParams.get('path') ?? ''
  const m = IMG_REF.exec(path)
  if (!m) throw bad('Caminho inválido')
  if ((await videoOwner(db, me)) !== m[1]) throw forbidden()
  const obj = env.STORAGE ? await env.STORAGE.get(`exercise-images/${path}`) : null
  if (!obj || !obj.body) throw new HttpError(404, 'Imagem não encontrada')
  return new Response(obj.body, {
    headers: { 'content-type': obj.httpMetadata?.contentType ?? 'image/jpeg', 'cache-control': 'private, max-age=86400' },
  })
}

// ------------------------------------------------------------------ photos

async function uploadPhoto(db: Db, me: Me, req: Request, env: HsEnv) {
  if (!env.STORAGE) throw new HttpError(503, 'Armazenamento indisponível')
  const { bytes, type, ext } = await readImageUpload(req)
  const path = `${me.id}/${uuid()}.${ext}`
  await env.STORAGE.put(`progress-photos/${path}`, bytes, { httpMetadata: { contentType: type } })
  return path
}

async function readPhoto(db: Db, me: Me, url: URL, env: HsEnv) {
  const path = url.searchParams.get('path') ?? ''
  const m = /^([0-9a-f-]{36})\/[0-9a-f-]{36}\.(jpg|png|webp|heic|heif)$/.exec(path)
  if (!m) throw bad('Caminho inválido')
  if (!(await canView(db, me, m[1]))) throw forbidden()
  const obj = env.STORAGE ? await env.STORAGE.get(`progress-photos/${path}`) : null
  if (!obj || !obj.body) throw new HttpError(404, 'Foto não encontrada')
  return new Response(obj.body, {
    headers: { 'content-type': obj.httpMetadata?.contentType ?? 'image/jpeg', 'cache-control': 'private, max-age=3600' },
  })
}

// ------------------------------------------------------------------ router

const json = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers } })

/** Handles every /api/* request. Returns null for other paths. */
export async function handleApi(req: Request, env: HsEnv): Promise<Response | null> {
  const url = new URL(req.url)
  if (!url.pathname.startsWith('/api/')) return null
  const db = env.DB
  if (!db) return json({ error: 'Banco de dados indisponível' }, 503)
  try {
    if (req.method !== 'GET' && req.method !== 'POST') throw new HttpError(405, 'Method Not Allowed')
    if (req.method === 'POST') {
      // CSRF: custom header (forces a CORS preflight, which we never allow) + same-origin check
      if (req.headers.get('x-hs') !== '1') throw forbidden()
      const origin = req.headers.get('origin')
      if (origin && origin !== url.origin) throw forbidden()
    }
    const path = url.pathname.slice(5)

    if (path === 'auth/signup' && req.method === 'POST') {
      const { user, cookie } = await signUp(db, obj(await req.json()))
      return json({ user }, 200, { 'set-cookie': cookie })
    }
    if (path === 'auth/login' && req.method === 'POST') {
      const { user, cookie } = await signIn(db, obj(await req.json()))
      return json({ user }, 200, { 'set-cookie': cookie })
    }
    if (path === 'auth/logout' && req.method === 'POST') {
      const token = getCookie(req, COOKIE)
      if (token && /^[0-9a-f]{64}$/.test(token)) await run(db, 'DELETE FROM auth_sessions WHERE token_hash = ?', await sha256(token))
      return json({ ok: true }, 200, { 'set-cookie': sessionCookie('', 0) })
    }

    if (path === 'invite' && req.method === 'GET') return json(await inviteInfo(db, (url.searchParams.get('code') ?? '').trim().toLowerCase()))

    const me = await currentUser(db, req)
    if (path === 'auth/session' && req.method === 'GET') {
      return json({ user: me ? { id: me.id, email: me.email, must_change: me.must_change } : null })
    }
    if (!me) throw new HttpError(401, 'Sessão expirada. Entre novamente.')
    if (me.frozen && path !== 'rpc/getMyProfile' && path !== 'auth/password') throw new HttpError(403, 'ACCOUNT_FROZEN')

    if (path === 'auth/password' && req.method === 'POST') {
      const pw = str(obj(await req.json()).password, 200) as string
      if (pw.length < 8) throw bad('Password should be at least 8 characters')
      await run(db, 'UPDATE users SET pass_hash = ?, must_change = 0 WHERE id = ?', await hashPassword(pw), me.id)
      return json({ ok: true })
    }
    if (path === 'photo' && req.method === 'POST') return json({ data: await uploadPhoto(db, me, req, env) })
    if (path === 'photo' && req.method === 'GET') return await readPhoto(db, me, url, env)
    if (path === 'exercise-image' && req.method === 'POST') return json({ data: await uploadExerciseImage(db, me, req, env) })
    if (path === 'exercise-image' && req.method === 'GET') return await readExerciseImage(db, me, url, env)
    if (path === 'video' && req.method === 'POST') return json({ data: await uploadVideo(db, me, req, url, env) })
    if (path === 'video' && req.method === 'GET') return await readVideo(db, me, req, url, env)

    const m = /^rpc\/([A-Za-z]+)$/.exec(path)
    if (m && req.method === 'POST' && Object.prototype.hasOwnProperty.call(rpc, m[1])) {
      const body = obj(await req.json())
      const args = Array.isArray(body.args) ? body.args : []
      return json({ data: (await rpc[m[1]](db, me, args, env)) ?? null })
    }
    throw new HttpError(404, 'Not found')
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.message }, e.status)
    if (e instanceof SyntaxError) return json({ error: 'JSON inválido' }, 400)
    console.error('api error', e instanceof Error ? e.message : 'unknown')
    return json({ error: 'Erro interno. Tente novamente.' }, 500)
  }
}
