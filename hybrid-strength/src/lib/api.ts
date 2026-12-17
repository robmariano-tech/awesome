import { supabase } from './supabase'
import type {
  ExerciseVideo,
  Announcement, ChatMessage, WaterLog,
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
  return { ...r, weight_kg: num(r.weight_kg), waist_cm: num(r.waist_cm), hip_cm: num(r.hip_cm), thigh_cm: num(r.thigh_cm), chest_cm: num(r.chest_cm), arm_cm: num(r.arm_cm) }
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
  const [sessions, sets, feedback, measurements, notes, water] = await Promise.all([
    fetchAll<WorkoutSession>((a, b) => supabase.from('workout_sessions').select('*').eq('athlete_id', athleteId).order('started_at').range(a, b)),
    fetchAll<SetRecord>((a, b) => supabase.from('set_records').select('*').eq('athlete_id', athleteId).order('id').range(a, b)),
    fetchAll<ExerciseFeedback>((a, b) => supabase.from('exercise_feedback').select('*').eq('athlete_id', athleteId).order('id').range(a, b)),
    fetchAll<BodyMeasurement>((a, b) => supabase.from('body_measurements').select('*').eq('athlete_id', athleteId).order('measured_on').order('created_at').range(a, b)),
    fetchAll<CoachNote>((a, b) => supabase.from('coach_notes').select('*').eq('athlete_id', athleteId).order('created_at', { ascending: false }).range(a, b)),
    fetchAll<WaterLog>((a, b) => supabase.from('water_logs').select('*').eq('athlete_id', athleteId).order('day').range(a, b)),
  ])
  return {
    athleteId, profile, athlete, program, phases, days, programExercises: pes,
    exercises: exercises.map((e) => ({ ...e, load_increment_kg: Number(e.load_increment_kg) })),
    sessions, sets: sets.map(normSet), feedback, measurements: measurements.map(normBM), notes, water,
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

export async function updateSession(id: string, patch: Partial<Pick<WorkoutSession, 'status' | 'completed_at' | 'athlete_notes' | 'intensity'>>): Promise<WorkoutSession> {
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

export async function updateAthleteProfile(id: string, patch: Partial<Pick<AthleteProfile, 'age' | 'height_cm' | 'training_level' | 'injuries' | 'goal' | 'goal_type'>>): Promise<void> {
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

// ----------------------------- athlete plan changes -----------------------------

export async function athleteSwapExercise(programExerciseId: string, newExerciseId: string): Promise<ProgramExercise> {
  return normPE(check(await supabase.rpc('athlete_swap_exercise', { p_program_exercise: programExerciseId, p_exercise: newExerciseId })) as ProgramExercise)
}

export async function athleteAddExercise(dayId: string, exerciseId: string): Promise<ProgramExercise> {
  return normPE(check(await supabase.rpc('athlete_add_exercise', { p_day: dayId, p_exercise: exerciseId })) as ProgramExercise)
}

export async function athleteRemoveAddedExercise(programExerciseId: string): Promise<void> {
  check(await supabase.rpc('athlete_remove_added_exercise', { p_program_exercise: programExerciseId }))
}

export async function acknowledgeAthleteChange(programExerciseId: string): Promise<void> {
  check(await supabase.from('program_exercises').update({ athlete_change: null, original_exercise_id: null }).eq('id', programExerciseId))
}

export async function alignProgramStartIfUnused(): Promise<void> { /* Supabase: the coach sets the start date */ }

// ----------------------------- chat & board -----------------------------

export async function listMessages(athleteId: string): Promise<ChatMessage[]> {
  return fetchAll<ChatMessage>((a, b) => supabase.from('messages').select('id, athlete_id, sender, body, created_at, read_at').eq('athlete_id', athleteId).order('created_at').range(a, b))
}

export async function sendMessage(athleteId: string, sender: 'coach' | 'athlete', body: string): Promise<ChatMessage> {
  const text = body.trim().slice(0, 4000)
  if (!text) throw new Error('Mensagem vazia')
  return check(await supabase.from('messages').insert({ athlete_id: athleteId, sender, body: text }).select('id, athlete_id, sender, body, created_at, read_at').single()) as ChatMessage
}

export async function markMessagesRead(_athleteId: string, reader: 'coach' | 'athlete', msgs: ChatMessage[]): Promise<void> {
  const ids = msgs.filter((m) => m.sender !== reader && !m.read_at).map((m) => m.id)
  if (ids.length) check(await supabase.from('messages').update({ read_at: new Date().toISOString() }).in('id', ids))
}

/** Polls every 8 s while the chat is open. */
export function subscribeMessages(athleteId: string, onChange: (m: ChatMessage[]) => void): () => void {
  let alive = true
  const tick = async () => { try { if (alive) onChange(await listMessages(athleteId)) } catch { /* offline */ } }
  const t = setInterval(tick, 8000)
  return () => { alive = false; clearInterval(t) }
}

export async function listAnnouncements(): Promise<Announcement[]> {
  return check(await supabase.from('announcements').select('id, title, body, pinned, created_at').order('pinned', { ascending: false }).order('created_at', { ascending: false })) as Announcement[]
}

export async function addAnnouncement(r: { title: string; body: string; pinned: boolean }): Promise<Announcement> {
  return check(await supabase.from('announcements').insert({ title: r.title.trim(), body: r.body.trim(), pinned: r.pinned }).select('id, title, body, pinned, created_at').single()) as Announcement
}

export async function deleteAnnouncement(id: string): Promise<void> {
  check(await supabase.from('announcements').delete().eq('id', id))
}

// ----------------------------- water -----------------------------

export async function setWater(athleteId: string, day: string, ml: number): Promise<WaterLog> {
  return check(await supabase.from('water_logs').upsert({ athlete_id: athleteId, day, ml: Math.max(0, Math.min(10000, Math.round(ml))) }, { onConflict: 'athlete_id,day' }).select().single()) as WaterLog
}

// ----------------------------- invite links -----------------------------

export async function getInviteCode(): Promise<string | null> {
  return check(await supabase.rpc('my_invite_code')) as string
}

export async function resetInviteCode(): Promise<string | null> {
  return check(await supabase.rpc('reset_invite_code')) as string
}

export async function joinCoach(code: string): Promise<boolean> {
  return Boolean(check(await supabase.rpc('join_coach', { p_code: code })))
}

// ----------------------------- password help -----------------------------

/** Supabase sends a reset e-mail instead; the coach cannot set passwords. */
export async function coachResetPassword(_athleteId: string): Promise<string | null> { return null }
export const canResetClientPasswords = false

// ----------------------------- program templates -----------------------------
// Only the self-hosted web version (api.web.ts) assigns templates.
export const canUseTemplates = false
export async function getDefaultTemplate(): Promise<string | null> { return null }
export async function setDefaultTemplate(_id: string): Promise<string | null> { return null }
export async function applyProgramTemplate(_athleteId: string, _id: string): Promise<void> { throw new Error('Indisponível nesta versão') }

// ----------------------------- coach videos -----------------------------
// Only the self-hosted web version stores coach videos.
export const canUseVideos = false
export async function listExerciseVideos(_exerciseId?: string): Promise<ExerciseVideo[]> { return [] }
export async function addYoutubeVideo(_exerciseId: string, _link: string, _title: string): Promise<ExerciseVideo> { throw new Error('Indisponível nesta versão') }
export async function uploadExerciseVideo(_exerciseId: string, _file: File, _title: string, _onProgress?: (pct: number) => void): Promise<ExerciseVideo> { throw new Error('Indisponível nesta versão') }
export async function deleteExerciseVideo(_id: string): Promise<void> { throw new Error('Indisponível nesta versão') }

export async function loadExercises(): Promise<Exercise[]> {
  const rows = check(await supabase.from('exercises').select('*').order('name_pt')) as Exercise[]
  return rows.map((e) => ({ ...e, load_increment_kg: Number(e.load_increment_kg) }))
}

/** Coach: e-mail and sign-up date of a client (self-hosted version only). */
export async function getClientOverview(_athleteId: string): Promise<{ email: string | null; joined_at: string | null }> { return { email: null, joined_at: null } }

// ----------------------------- initial questionnaire -----------------------------
// Only the self-hosted web version stores the questionnaire.
export const canUseIntake = false
export async function getIntake(_athleteId: string): Promise<import('./intake').IntakeRecord | null> { return null }
export async function saveIntake(_answers: import('./intake').IntakeAnswers): Promise<void> { throw new Error('Indisponível nesta versão') }

// ----------------------------- personal invites & client accounts -----------------------------
// Only the self-hosted web version has single-use invites, pause and delete.
export const canManageClients = false
export interface InviteRow { code: string; name: string; created_at: string; used_at: string | null; used_by_name: string | null }
export async function getInviteInfo(_code: string): Promise<{ valid: boolean; used?: boolean; personal?: boolean; name?: string; coach?: string } | null> { return null }
export async function listInvites(): Promise<InviteRow[]> { return [] }
export async function createInvite(_name: string): Promise<InviteRow> { throw new Error('Indisponível nesta versão') }
export async function revokeInvite(_code: string): Promise<void> { throw new Error('Indisponível nesta versão') }
export async function getGeneralLink(): Promise<{ enabled: boolean; code: string } | null> { return null }
export async function setGeneralLink(_enabled: boolean): Promise<boolean> { throw new Error('Indisponível nesta versão') }
export async function setClientFrozen(_athleteId: string, _frozen: boolean): Promise<string | null> { throw new Error('Indisponível nesta versão') }
export async function deleteClient(_athleteId: string): Promise<void> { throw new Error('Indisponível nesta versão') }

// ----------------------------- menstrual cycle -----------------------------
// Only the self-hosted web version stores cycle data.
export const canUseCycle = false
export async function getCycle(_athleteId: string): Promise<import('./cycle').CycleData | null> { return null }
export async function saveCycleSettings(_s: Omit<import('./cycle').CycleSettings, 'updated_at'>): Promise<void> { throw new Error('Indisponível nesta versão') }
export async function logPeriod(_start: string, _end?: string | null): Promise<import('./cycle').CyclePeriod> { throw new Error('Indisponível nesta versão') }
export async function deletePeriod(_id: string): Promise<void> { throw new Error('Indisponível nesta versão') }

// coach's own exercises
export const canUseCustomExercises = false
export async function saveCustomExercise(_id: string | null, _d: import('./types').CustomExerciseInput): Promise<Exercise> { throw new Error('Indisponível nesta versão') }
export async function deleteCustomExercise(_id: string): Promise<'deleted' | 'hidden'> { throw new Error('Indisponível nesta versão') }
export async function setExerciseHidden(_id: string, _hidden: boolean): Promise<void> { throw new Error('Indisponível nesta versão') }
export async function uploadExerciseImage(_file: File): Promise<string> { throw new Error('Indisponível nesta versão') }

// planned load per set + day order
export const canUseSetLoads = false
export async function reorderDay(_dayId: string, ids: string[]): Promise<void> {
  for (let i = 0; i < ids.length; i++) await updateProgramExercise(ids[i], { position: i + 1 })
}

// tick a workout as done (athlete or coach)
export const canMarkDone = false
export async function markDayDone(_p: { athleteId: string; dayId: string; week: number }): Promise<import('./types').WorkoutSession> { throw new Error('Indisponível nesta versão') }
export async function unmarkDayDone(_sessionId: string): Promise<void> { throw new Error('Indisponível nesta versão') }
/** Removing a logged exercise keeps its sets in the history. */
export const keepsRemovedHistory = false
export const canStandardize = false
export async function standardizePlans(_dryRun: boolean): Promise<import('./types').StandardizeReport[]> { throw new Error('Indisponível nesta versão') }
