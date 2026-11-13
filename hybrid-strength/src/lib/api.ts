import { supabase } from './supabase'
import type {
  AthleteData, AthleteProfile, BodyMeasurement, CoachNote, Exercise, ExerciseFeedback, Profile,
  Program, ProgramDay, ProgramExercise, ProgramPhase, SetRecord, WorkoutSession,
} from './types'

function check<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message)
  return res.data as T
}

/** Fetch every row (PostgREST caps responses at 1000 rows). */
async function fetchAll<T>(build: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]> {
  const page = 1000
  const out: T[] = []
  for (let from = 0; ; from += page) {
    const rows = check(await build(from, from + page - 1)) ?? []
    out.push(...rows)
    if (rows.length < page) return out
  }
}

const num = (v: unknown) => (v == null ? null : Number(v))

function normSet(r: SetRecord): SetRecord {
  return { ...r, weight_kg: num(r.weight_kg) }
}
function normPE(r: ProgramExercise): ProgramExercise {
  return { ...r, target_load_kg: num(r.target_load_kg) }
}
function normBM(r: BodyMeasurement): BodyMeasurement {
  return { ...r, weight_kg: num(r.weight_kg), waist_cm: num(r.waist_cm), hip_cm: num(r.hip_cm), thigh_cm: num(r.thigh_cm) }
}

export async function getMyProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle()
  if (error) throw new Error(error.message)
  return data as Profile | null
}

export async function getAthleteProfile(id: string): Promise<AthleteProfile> {
  return check(await supabase.from('athlete_profiles').select('*').eq('id', id).single()) as AthleteProfile
}

export async function listMyAthletes(coachId: string): Promise<{ athlete: AthleteProfile; profile: Profile; pending?: boolean }[]> {
  const athletes = check(await supabase.from('athlete_profiles').select('*').eq('coach_id', coachId)) as AthleteProfile[]
  if (!athletes.length) return []
  const profiles = check(await supabase.from('profiles').select('*').in('id', athletes.map((a) => a.id))) as Profile[]
  return athletes.map((a) => ({ athlete: a, profile: profiles.find((p) => p.id === a.id)! })).filter((x) => x.profile)
}

export async function loadAthleteData(athleteId: string): Promise<AthleteData> {
  const [profile, athlete, programs, exercises] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', athleteId).single().then(check) as Promise<Profile>,
    supabase.from('athlete_profiles').select('*').eq('id', athleteId).single().then(check) as Promise<AthleteProfile>,
    supabase.from('programs').select('*').eq('athlete_id', athleteId).eq('active', true).then(check) as Promise<Program[]>,
    supabase.from('exercises').select('*').order('name_pt').then(check) as Promise<Exercise[]>,
  ])
  const program = programs[0] ?? null
  let phases: ProgramPhase[] = [], days: ProgramDay[] = [], pes: ProgramExercise[] = []
  if (program) {
    ;[phases, days] = await Promise.all([
      supabase.from('program_phases').select('*').eq('program_id', program.id).order('week_from').then(check) as Promise<ProgramPhase[]>,
      supabase.from('program_days').select('*').eq('program_id', program.id).order('position').then(check) as Promise<ProgramDay[]>,
    ])
    if (days.length) {
      pes = (check(await supabase.from('program_exercises').select('*').in('day_id', days.map((d) => d.id)).order('position')) as ProgramExercise[]).map(normPE)
    }
  }
  const [sessions, sets, feedback, measurements, notes] = await Promise.all([
    fetchAll<WorkoutSession>((a, b) => supabase.from('workout_sessions').select('*').eq('athlete_id', athleteId).order('started_at').range(a, b)),
    fetchAll<SetRecord>((a, b) => supabase.from('set_records').select('*').eq('athlete_id', athleteId).order('id').range(a, b)),
    fetchAll<ExerciseFeedback>((a, b) => supabase.from('exercise_feedback').select('*').eq('athlete_id', athleteId).order('id').range(a, b)),
    fetchAll<BodyMeasurement>((a, b) => supabase.from('body_measurements').select('*').eq('athlete_id', athleteId).order('measured_on').order('created_at').range(a, b)),
    fetchAll<CoachNote>((a, b) => supabase.from('coach_notes').select('*').eq('athlete_id', athleteId).order('created_at', { ascending: false }).range(a, b)),
  ])
  return {
    athleteId, profile, athlete, program, phases, days, programExercises: pes,
    exercises: exercises.map((e) => ({ ...e, load_increment_kg: Number(e.load_increment_kg) })),
    sessions, sets: sets.map(normSet), feedback, measurements: measurements.map(normBM), notes,
  }
}

// ----------------------------- workouts -----------------------------

export async function startSession(p: { athleteId: string; programId: string; dayId: string; week: number }): Promise<WorkoutSession> {
  return check(await supabase.from('workout_sessions').insert({
    athlete_id: p.athleteId, program_id: p.programId, program_day_id: p.dayId, week_number: p.week,
  }).select().single()) as WorkoutSession
}

export async function upsertSet(r: Omit<SetRecord, 'id'> & { id?: string }): Promise<SetRecord> {
  const { id: _id, updated_at: _u, ...row } = r
  return normSet(check(await supabase.from('set_records')
    .upsert(row, { onConflict: 'session_id,program_exercise_id,set_number' }).select().single()) as SetRecord)
}

export async function upsertFeedback(r: Omit<ExerciseFeedback, 'id'>): Promise<ExerciseFeedback> {
  return check(await supabase.from('exercise_feedback')
    .upsert(r, { onConflict: 'session_id,program_exercise_id' }).select().single()) as ExerciseFeedback
}

export async function updateSession(id: string, patch: Partial<Pick<WorkoutSession, 'status' | 'completed_at' | 'athlete_notes'>>): Promise<WorkoutSession> {
  return check(await supabase.from('workout_sessions').update(patch).eq('id', id).select().single()) as WorkoutSession
}

export async function deleteSession(id: string): Promise<void> {
  check(await supabase.from('workout_sessions').delete().eq('id', id))
}

export async function acceptLoad(programExerciseId: string, kg: number): Promise<void> {
  check(await supabase.rpc('accept_load', { p_program_exercise: programExerciseId, p_load: kg }))
}

// ----------------------------- body -----------------------------

export async function addMeasurement(r: Omit<BodyMeasurement, 'id' | 'created_at'>): Promise<BodyMeasurement> {
  return normBM(check(await supabase.from('body_measurements').insert(r).select().single()) as BodyMeasurement)
}

export async function updateMeasurement(id: string, r: Partial<BodyMeasurement>): Promise<BodyMeasurement> {
  return normBM(check(await supabase.from('body_measurements').update(r).eq('id', id).select().single()) as BodyMeasurement)
}

export async function deleteMeasurement(m: BodyMeasurement): Promise<void> {
  if (m.photo_path) await supabase.storage.from('progress-photos').remove([m.photo_path])
  check(await supabase.from('body_measurements').delete().eq('id', m.id))
}

export async function uploadProgressPhoto(athleteId: string, file: File): Promise<string> {
  const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '')
  const path = `${athleteId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`
  const { error } = await supabase.storage.from('progress-photos').upload(path, file, { contentType: file.type || 'image/jpeg', upsert: false })
  if (error) throw new Error(error.message)
  return path
}

export async function signedPhotoUrl(path: string): Promise<string | null> {
  const { data, error } = await supabase.storage.from('progress-photos').createSignedUrl(path, 60 * 60)
  if (error) return null
  return data.signedUrl
}

// ----------------------------- profile -----------------------------

export async function updateFullName(id: string, full_name: string): Promise<void> {
  check(await supabase.from('profiles').update({ full_name }).eq('id', id))
}

export async function updateAthleteProfile(id: string, patch: Partial<Pick<AthleteProfile, 'age' | 'height_cm' | 'training_level' | 'injuries' | 'goal'>>): Promise<void> {
  check(await supabase.from('athlete_profiles').update(patch).eq('id', id))
}

// ----------------------------- coach -----------------------------

export async function addCoachNote(r: { athlete_id: string; coach_id: string; week_number: number | null; body: string }): Promise<CoachNote> {
  return check(await supabase.from('coach_notes').insert(r).select().single()) as CoachNote
}

export async function deleteCoachNote(id: string): Promise<void> {
  check(await supabase.from('coach_notes').delete().eq('id', id))
}

export async function updateProgramExercise(id: string, patch: Partial<Omit<ProgramExercise, 'id' | 'day_id'>>): Promise<ProgramExercise> {
  return normPE(check(await supabase.from('program_exercises').update(patch).eq('id', id).select().single()) as ProgramExercise)
}

export async function addProgramExercise(r: Omit<ProgramExercise, 'id'>): Promise<ProgramExercise> {
  return normPE(check(await supabase.from('program_exercises').insert(r).select().single()) as ProgramExercise)
}

export async function deleteProgramExercise(id: string): Promise<void> {
  check(await supabase.from('program_exercises').delete().eq('id', id))
}

export async function updateProgramDay(id: string, patch: Partial<Pick<ProgramDay, 'name' | 'focus' | 'weekday'>>): Promise<void> {
  check(await supabase.from('program_days').update(patch).eq('id', id))
}

export async function updateProgram(id: string, patch: Partial<Pick<Program, 'name' | 'start_date'>>): Promise<void> {
  check(await supabase.from('programs').update(patch).eq('id', id))
}
