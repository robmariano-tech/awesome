// claude.ai artifact backend — same exports as api.ts (Supabase), stored in the
// artifact's private database. Single-athlete app: the artifact OWNER is the
// coach; the person she shares it with (as Editor) is the athlete.
import exercisesJson from '../data/exercises.json'
import template from '../data/programTemplate.json'
import { call, db, getAll, getAssets, newId } from './claudeRuntime'
import { toISODate } from './progression'
import type {
  AthleteData, AthleteProfile, BodyMeasurement, CoachNote, Exercise, ExerciseFeedback, Profile,
  Program, ProgramDay, ProgramExercise, ProgramPhase, SetRecord, WorkoutSession,
} from './types'

export const ATHLETE_ID = 'athlete'
export const COACH_ID = 'coach'
const PROFILE_DOC = 'app/profile'
const PROGRAM_DOC = 'app/program'

const exercises: Exercise[] = (exercisesJson as unknown as Exercise[]).map((e) => ({ ...e, load_increment_kg: Number(e.load_increment_kg) }))

interface ProfileDoc {
  athleteUserId: string | null
  full_name: string
  coach_name: string
  age: number | null
  height_cm: number | null
  training_level: string | null
  injuries: string | null
  goal: string | null
}
interface ProgramDoc {
  program: Program
  phases: ProgramPhase[]
  days: ProgramDay[]
  programExercises: ProgramExercise[]
}

// one write at a time per document
const chains = new Map<string, Promise<unknown>>()
function serial<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const prev = chains.get(key) ?? Promise.resolve()
  const next = prev.catch(() => undefined).then(fn)
  chains.set(key, next)
  return next
}
const clean = <T extends object>(o: T) => JSON.parse(JSON.stringify(o)) as Record<string, unknown>

// ------------------------------------------------------------- profile

export const DEFAULT_PROFILE: ProfileDoc = {
  athleteUserId: null, full_name: '', coach_name: '',
  age: 27, height_cm: 160, training_level: 'Iniciante / Intermediária', injuries: 'Nenhuma relatada', goal: null,
}

export async function readProfileDoc(): Promise<ProfileDoc | null> {
  const d = await db()
  const s = await call(() => d.doc(PROFILE_DOC).get())
  return s.exists ? ({ ...DEFAULT_PROFILE, ...(s.data() as Partial<ProfileDoc>) }) : null
}

export async function writeProfileDoc(p: ProfileDoc): Promise<void> {
  const d = await db()
  await serial(PROFILE_DOC, () => call(() => d.doc(PROFILE_DOC).set(clean(p))))
}

async function patchProfile(patch: Partial<ProfileDoc>) {
  const cur = (await readProfileDoc()) ?? DEFAULT_PROFILE
  await writeProfileDoc({ ...cur, ...patch })
}

function toAthleteProfile(p: ProfileDoc): AthleteProfile {
  return { id: ATHLETE_ID, coach_id: COACH_ID, age: p.age, height_cm: p.height_cm, training_level: p.training_level, injuries: p.injuries, goal: p.goal }
}
function toProfile(p: ProfileDoc): Profile {
  return { id: ATHLETE_ID, role: 'athlete', full_name: p.full_name || 'Atleta', created_at: '' }
}

export async function getMyProfile(_userId: string): Promise<Profile | null> {
  // Resolved by the artifact AuthProvider instead.
  return null
}

export async function getAthleteProfile(_id: string): Promise<AthleteProfile> {
  return toAthleteProfile((await readProfileDoc()) ?? DEFAULT_PROFILE)
}

export async function listMyAthletes(_coachId: string): Promise<{ athlete: AthleteProfile; profile: Profile; pending?: boolean }[]> {
  // Single-athlete app: always list her, so the coach can set up the program before she joins.
  const p = (await readProfileDoc()) ?? DEFAULT_PROFILE
  const pending = !p.athleteUserId
  const profile = toProfile(p)
  if (pending && !p.full_name) profile.full_name = 'Sua atleta'
  return [{ athlete: toAthleteProfile(p), profile, pending }]
}

export async function updateFullName(id: string, full_name: string): Promise<void> {
  if (id === COACH_ID) await patchProfile({ coach_name: full_name })
  else await patchProfile({ full_name })
}

export async function updateAthleteProfile(_id: string, patch: Partial<Pick<AthleteProfile, 'age' | 'height_cm' | 'training_level' | 'injuries' | 'goal'>>): Promise<void> {
  await patchProfile(patch)
}

// ------------------------------------------------------------- program

function mondayOfThisWeek(): string {
  const d = new Date()
  const day = (d.getDay() + 6) % 7
  d.setDate(d.getDate() - day)
  return toISODate(d)
}

export function buildDefaultProgram(): ProgramDoc {
  const programId = 'program'
  const program: Program = { id: programId, athlete_id: ATHLETE_ID, name: 'Hybrid Strength · Bloco 8 semanas', start_date: mondayOfThisWeek(), weeks: 8, active: true }
  const phases = template.phases.map((p, i) => ({ id: `phase${i + 1}`, program_id: programId, ...p }))
  const days: ProgramDay[] = []
  const programExercises: ProgramExercise[] = []
  for (const d of template.days) {
    const dayId = `day${d.position}`
    days.push({ id: dayId, program_id: programId, position: d.position, code: d.code, name: d.name, focus: d.focus, weekday: d.weekday })
    for (const x of d.exercises) {
      programExercises.push({
        id: `${dayId}-${x.slug}`, day_id: dayId, exercise_id: x.slug, position: x.position, sets: x.sets,
        reps_min: x.reps_min, reps_max: x.reps_max, per_side: x.per_side, rest_seconds: x.rest_seconds, target_load_kg: null, coach_notes: '',
      })
    }
  }
  return { program, phases, days, programExercises }
}

async function readProgram(): Promise<ProgramDoc | null> {
  const d = await db()
  const s = await call(() => d.doc(PROGRAM_DOC).get())
  return s.exists ? (s.data() as unknown as ProgramDoc) : null
}

async function ensureProgram(): Promise<ProgramDoc> {
  const cur = await readProgram()
  if (cur) return cur
  const p = buildDefaultProgram()
  const d = await db()
  const lease = await call(() => d.doc(PROGRAM_DOC).acquire({ holder: newId(), ttlMs: 5000 }))
  if (lease.acquired) {
    const again = await readProgram()
    if (again) return again
    await serial(PROGRAM_DOC, () => call(() => d.doc(PROGRAM_DOC).set(clean(p))))
    return p
  }
  await new Promise((r) => setTimeout(r, 1500))
  return (await readProgram()) ?? p
}

/** Read-modify-write the program document. */
function mutateProgram(fn: (p: ProgramDoc) => ProgramDoc): Promise<ProgramDoc> {
  return serial(PROGRAM_DOC, async () => {
    const cur = await ensureProgram()
    const next = fn(structuredClone(cur))
    const d = await db()
    await call(() => d.doc(PROGRAM_DOC).set(clean(next)))
    return next
  })
}

export async function updateProgramExercise(id: string, patch: Partial<Omit<ProgramExercise, 'id' | 'day_id'>>): Promise<ProgramExercise> {
  let row: ProgramExercise | undefined
  await mutateProgram((p) => {
    p.programExercises = p.programExercises.map((x) => (x.id === id ? (row = { ...x, ...patch }) : x))
    return p
  })
  if (!row) throw new Error('Exercício do programa não encontrado.')
  return row
}

export async function addProgramExercise(r: Omit<ProgramExercise, 'id'>): Promise<ProgramExercise> {
  const row = { ...r, id: `${r.day_id}-${newId()}` }
  await mutateProgram((p) => { p.programExercises.push(row); return p })
  return row
}

export async function deleteProgramExercise(id: string): Promise<void> {
  await mutateProgram((p) => { p.programExercises = p.programExercises.filter((x) => x.id !== id); return p })
  // remove its logged sets as the SQL version does (cascade)
  const d = await db()
  const sets = await call(() => d.collection('sets').where('program_exercise_id', '==', id).get())
  for (const s of sets.docs) await call(() => d.doc(`sets/${s.id}`).delete())
}

export async function updateProgramDay(id: string, patch: Partial<Pick<ProgramDay, 'name' | 'focus' | 'weekday'>>): Promise<void> {
  await mutateProgram((p) => { p.days = p.days.map((x) => (x.id === id ? { ...x, ...patch } : x)); return p })
}

export async function updateProgram(_id: string, patch: Partial<Pick<Program, 'name' | 'start_date'>>): Promise<void> {
  await mutateProgram((p) => { p.program = { ...p.program, ...patch }; return p })
}

export async function acceptLoad(programExerciseId: string, kg: number): Promise<void> {
  if (!(kg >= 0 && kg <= 500)) throw new Error('Carga inválida')
  await updateProgramExercise(programExerciseId, { target_load_kg: kg })
}

// ------------------------------------------------------------- load all

export async function loadAthleteData(_athleteId: string): Promise<AthleteData> {
  const [prof, prog, sessions, sets, feedback, measurements, notes] = await Promise.all([
    readProfileDoc(),
    ensureProgram(),
    getAll<WorkoutSession>('sessions'),
    getAll<SetRecord>('sets'),
    getAll<ExerciseFeedback>('feedback'),
    getAll<BodyMeasurement>('measurements'),
    getAll<CoachNote>('notes'),
  ])
  const p = prof ?? DEFAULT_PROFILE
  return {
    athleteId: ATHLETE_ID,
    profile: toProfile(p),
    athlete: toAthleteProfile(p),
    program: prog.program,
    phases: prog.phases,
    days: prog.days,
    programExercises: prog.programExercises,
    exercises,
    sessions: sessions.sort((a, b) => a.started_at.localeCompare(b.started_at)),
    sets,
    feedback,
    measurements: measurements.sort((a, b) => a.measured_on.localeCompare(b.measured_on) || a.created_at.localeCompare(b.created_at)),
    notes: notes.sort((a, b) => b.created_at.localeCompare(a.created_at)),
  }
}

// ------------------------------------------------------------- workouts

export async function startSession(p: { athleteId: string; programId: string; dayId: string; week: number }): Promise<WorkoutSession> {
  const s: WorkoutSession = {
    id: newId(), athlete_id: ATHLETE_ID, program_id: p.programId, program_day_id: p.dayId, week_number: p.week,
    status: 'in_progress', started_at: new Date().toISOString(), completed_at: null, athlete_notes: '',
  }
  const d = await db()
  await call(() => d.doc(`sessions/${s.id}`).set(clean(s)))
  return s
}

export async function updateSession(id: string, patch: Partial<Pick<WorkoutSession, 'status' | 'completed_at' | 'athlete_notes'>>): Promise<WorkoutSession> {
  const d = await db()
  return serial(`sessions/${id}`, async () => {
    const cur = await call(() => d.doc(`sessions/${id}`).get())
    if (!cur.exists) throw new Error('Treino não encontrado.')
    const next = { ...(cur.data() as unknown as WorkoutSession), ...patch, id }
    await call(() => d.doc(`sessions/${id}`).set(clean(next)))
    return next
  })
}

export async function deleteSession(id: string): Promise<void> {
  const d = await db()
  for (const coll of ['sets', 'feedback']) {
    const q = await call(() => d.collection(coll).where('session_id', '==', id).get())
    for (const s of q.docs) await call(() => d.doc(`${coll}/${s.id}`).delete())
  }
  await call(() => d.doc(`sessions/${id}`).delete())
}

const setDocId = (r: Pick<SetRecord, 'session_id' | 'program_exercise_id' | 'set_number'>) => `${r.session_id}_${r.program_exercise_id}_${r.set_number}`

export async function upsertSet(r: Omit<SetRecord, 'id'> & { id?: string }): Promise<SetRecord> {
  const id = setDocId(r)
  const row: SetRecord = { ...r, id, athlete_id: ATHLETE_ID, updated_at: new Date().toISOString() }
  const d = await db()
  await serial(`sets/${id}`, () => call(() => d.doc(`sets/${id}`).set(clean(row))))
  return row
}

export async function upsertFeedback(r: Omit<ExerciseFeedback, 'id'>): Promise<ExerciseFeedback> {
  const id = `${r.session_id}_${r.program_exercise_id}`
  const row: ExerciseFeedback = { ...r, id, athlete_id: ATHLETE_ID }
  const d = await db()
  await serial(`feedback/${id}`, () => call(() => d.doc(`feedback/${id}`).set(clean(row))))
  return row
}

// ------------------------------------------------------------- body

function checkRanges(r: Partial<BodyMeasurement>) {
  const bad = (v: number | null | undefined, lo: number, hi: number) => v != null && (v < lo || v > hi)
  if (bad(r.weight_kg, 25, 300) || bad(r.waist_cm, 30, 250) || bad(r.hip_cm, 30, 250) || bad(r.thigh_cm, 20, 150)) {
    throw new Error('check constraint')
  }
}

export async function addMeasurement(r: Omit<BodyMeasurement, 'id' | 'created_at'>): Promise<BodyMeasurement> {
  checkRanges(r)
  const row: BodyMeasurement = { ...r, athlete_id: ATHLETE_ID, id: newId(), created_at: new Date().toISOString() }
  const d = await db()
  await call(() => d.doc(`measurements/${row.id}`).set(clean(row)))
  return row
}

export async function updateMeasurement(id: string, r: Partial<BodyMeasurement>): Promise<BodyMeasurement> {
  checkRanges(r)
  const d = await db()
  const cur = await call(() => d.doc(`measurements/${id}`).get())
  const next = { ...(cur.data() as unknown as BodyMeasurement), ...r, id }
  await call(() => d.doc(`measurements/${id}`).set(clean(next)))
  return next
}

export async function deleteMeasurement(m: BodyMeasurement): Promise<void> {
  if (m.photo_path) {
    const assets = await getAssets()
    try { await assets?.delete(m.photo_path) } catch { /* ignore */ }
  }
  const d = await db()
  await call(() => d.doc(`measurements/${m.id}`).delete())
}

/** Shrink big phone photos before uploading. */
async function downscale(file: File, max = 1600): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(file)
    const scale = Math.min(1, max / Math.max(bmp.width, bmp.height))
    if (scale >= 1 && file.size < 2_000_000) return file
    const c = document.createElement('canvas')
    c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale)
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height)
    return await new Promise<Blob>((res) => c.toBlob((b) => res(b ?? file), 'image/jpeg', 0.85))
  } catch {
    return file
  }
}

export async function uploadProgressPhoto(_athleteId: string, file: File): Promise<string> {
  const assets = await getAssets()
  if (!assets) throw new Error('Envio de fotos indisponível nesta visualização.')
  const blob = await downscale(file)
  const res = await call<{ id: string }>(() => assets.upload(blob))
  return res.id
}

export async function signedPhotoUrl(path: string): Promise<string | null> {
  return `/_blob/${path}`
}

// ------------------------------------------------------------- coach notes

export async function addCoachNote(r: { athlete_id: string; coach_id: string; week_number: number | null; body: string }): Promise<CoachNote> {
  const row: CoachNote = { ...r, athlete_id: ATHLETE_ID, coach_id: COACH_ID, id: newId(), created_at: new Date().toISOString() }
  const d = await db()
  await call(() => d.doc(`notes/${row.id}`).set(clean(row)))
  return row
}

export async function deleteCoachNote(id: string): Promise<void> {
  const d = await db()
  await call(() => d.doc(`notes/${id}`).delete())
}
