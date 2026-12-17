// Self-hosted web version — same exports as api.ts, talking to the app's own
// /api/rpc/* endpoints (worker/hsApi.ts enforces who can see / change what).
import exercisesJson from '../data/exercises.json'
import { apiFetch } from './supabase.web'
import type {
  ExerciseVideo,
  Announcement, ChatMessage, WaterLog,
  AthleteData, AthleteProfile, BodyMeasurement, CoachNote, Exercise, ExerciseFeedback, Profile,
  Program, ProgramDay, ProgramExercise, SetRecord, WorkoutSession,
} from './types'

// images are stored relative (artifact build); the web build serves them from the site root
const exercises: Exercise[] = (exercisesJson as unknown as Exercise[]).map((e) => ({ ...e, images: e.images.map((i) => (i.startsWith('/') || i.startsWith('http') ? i : `/${i}`)), load_increment_kg: Number(e.load_increment_kg) }))

async function call<T>(name: string, ...args: unknown[]): Promise<T> {
  const r = await apiFetch(`rpc/${name}`, { args })
  if (!r.ok && r.data.error === 'ACCOUNT_FROZEN' && typeof window !== 'undefined') { window.location.reload(); return new Promise<T>(() => {}) }
  if (!r.ok) throw new Error(String(r.data.error ?? `Erro ${r.status}`))
  return r.data.data as T
}

export async function getMyProfile(_userId: string): Promise<Profile | null> { return call('getMyProfile') }
export async function getAthleteProfile(id: string): Promise<AthleteProfile> { return call('getAthleteProfile', id) }
export async function listMyAthletes(_coachId: string): Promise<{ athlete: AthleteProfile; profile: Profile; pending?: boolean }[]> { return call('listMyAthletes') }

/** Built-in library + the coach's own exercises; hidden ones are flagged (kept so old plans still resolve). */
async function allExercises(): Promise<Exercise[]> {
  const c = await call<{ exercises: Exercise[]; hidden: string[] }>('listCustomExercises')
  const h = new Set(c.hidden)
  return [...exercises, ...c.exercises].map((e) => (h.has(e.id) ? { ...e, hidden: true } : e))
}

export async function loadAthleteData(athleteId: string): Promise<AthleteData> {
  const [d, ex] = await Promise.all([call<Omit<AthleteData, 'exercises'>>('loadAthleteData', athleteId), allExercises()])
  return { ...d, exercises: ex }
}

// workouts
export async function startSession(p: { athleteId: string; programId: string; dayId: string; week: number }): Promise<WorkoutSession> { return call('startSession', p) }
export async function upsertSet(r: Omit<SetRecord, 'id'> & { id?: string }): Promise<SetRecord> { return call('upsertSet', r) }
export async function upsertFeedback(r: Omit<ExerciseFeedback, 'id'>): Promise<ExerciseFeedback> { return call('upsertFeedback', r) }
export async function updateSession(id: string, patch: Partial<Pick<WorkoutSession, 'status' | 'completed_at' | 'athlete_notes' | 'intensity'>>): Promise<WorkoutSession> { return call('updateSession', id, patch) }
export async function deleteSession(id: string): Promise<void> { await call('deleteSession', id) }
export async function acceptLoad(programExerciseId: string, kg: number): Promise<void> { await call('acceptLoad', programExerciseId, kg) }

// body
export async function addMeasurement(r: Omit<BodyMeasurement, 'id' | 'created_at'>): Promise<BodyMeasurement> { return call('addMeasurement', r) }
export async function updateMeasurement(id: string, r: Partial<BodyMeasurement>): Promise<BodyMeasurement> { return call('updateMeasurement', id, r) }
export async function deleteMeasurement(m: BodyMeasurement): Promise<void> { await call('deleteMeasurement', { id: m.id }) }

export async function uploadProgressPhoto(_athleteId: string, file: File): Promise<string> {
  const form = new FormData()
  form.append('file', file)
  const res = await fetch('/api/photo', { method: 'POST', body: form, credentials: 'same-origin', headers: { 'x-hs': '1' } })
  const data = await res.json().catch(() => ({})) as { data?: string; error?: string }
  if (!res.ok || !data.data) throw new Error(data.error ?? 'Falha ao enviar a foto')
  return data.data
}
export async function signedPhotoUrl(path: string): Promise<string | null> {
  return `/api/photo?path=${encodeURIComponent(path)}`
}

// profile
export async function updateFullName(id: string, full_name: string): Promise<void> { await call('updateFullName', id, full_name) }
export async function updateAthleteProfile(id: string, patch: Partial<Pick<AthleteProfile, 'age' | 'height_cm' | 'training_level' | 'injuries' | 'goal' | 'goal_type'>>): Promise<void> { await call('updateAthleteProfile', id, patch) }

// coach
export async function addCoachNote(r: { athlete_id: string; coach_id: string; week_number: number | null; body: string }): Promise<CoachNote> { return call('addCoachNote', r) }
export async function deleteCoachNote(id: string): Promise<void> { await call('deleteCoachNote', id) }
export async function updateProgramExercise(id: string, patch: Partial<Omit<ProgramExercise, 'id' | 'day_id'>>): Promise<ProgramExercise> { return call('updateProgramExercise', id, patch) }
export async function addProgramExercise(r: Omit<ProgramExercise, 'id'>): Promise<ProgramExercise> { return call('addProgramExercise', r) }
export async function deleteProgramExercise(id: string): Promise<void> { await call('deleteProgramExercise', id) }
export async function updateProgramDay(id: string, patch: Partial<Pick<ProgramDay, 'name' | 'focus' | 'weekday'>>): Promise<void> { await call('updateProgramDay', id, patch) }
export async function updateProgram(id: string, patch: Partial<Pick<Program, 'name' | 'start_date'>>): Promise<void> { await call('updateProgram', id, patch) }

/** Coach: create a temporary password for a client who forgot hers. */
export async function coachResetPassword(athleteId: string): Promise<string | null> { return call('coachResetPassword', athleteId) }
export const canResetClientPasswords = true

// athlete plan changes
export async function athleteSwapExercise(programExerciseId: string, newExerciseId: string): Promise<ProgramExercise> { return call('athleteSwapExercise', programExerciseId, newExerciseId) }
export async function athleteAddExercise(dayId: string, exerciseId: string): Promise<ProgramExercise> { return call('athleteAddExercise', dayId, exerciseId) }
export async function athleteRemoveAddedExercise(programExerciseId: string): Promise<void> { await call('athleteRemoveAddedExercise', programExerciseId) }
export async function acknowledgeAthleteChange(programExerciseId: string): Promise<void> { await call('acknowledgeAthleteChange', programExerciseId) }
export async function alignProgramStartIfUnused(): Promise<void> { /* the coach sets the start date */ }

// chat & board
export async function listMessages(athleteId: string): Promise<ChatMessage[]> { return call('listMessages', athleteId) }
export async function sendMessage(athleteId: string, sender: 'coach' | 'athlete', body: string): Promise<ChatMessage> {
  const text = body.trim().slice(0, 4000)
  if (!text) throw new Error('Mensagem vazia')
  return call('sendMessage', athleteId, sender, text)
}
export async function markMessagesRead(athleteId: string, reader: 'coach' | 'athlete', msgs: ChatMessage[]): Promise<void> {
  const ids = msgs.filter((m) => m.sender !== reader && !m.read_at).map((m) => ({ id: m.id }))
  if (ids.length) await call('markMessagesRead', athleteId, reader, ids)
}
/** Polls every 8 s while the chat is open. */
export function subscribeMessages(athleteId: string, onChange: (m: ChatMessage[]) => void): () => void {
  let alive = true
  const tick = async () => { try { if (alive) onChange(await listMessages(athleteId)) } catch { /* offline */ } }
  const t = setInterval(tick, 8000)
  return () => { alive = false; clearInterval(t) }
}
export async function listAnnouncements(): Promise<Announcement[]> { return call('listAnnouncements') }
export async function addAnnouncement(r: { title: string; body: string; pinned: boolean }): Promise<Announcement> { return call('addAnnouncement', r) }
export async function deleteAnnouncement(id: string): Promise<void> { await call('deleteAnnouncement', id) }

// water
export async function setWater(athleteId: string, day: string, ml: number): Promise<WaterLog> { return call('setWater', athleteId, day, ml) }

// invite links
export async function getInviteCode(): Promise<string | null> { return call('getInviteCode') }
export async function resetInviteCode(): Promise<string | null> { return call('resetInviteCode') }
export async function joinCoach(code: string): Promise<boolean> { return Boolean(await call('joinCoach', code)) }

// program templates
export const canUseTemplates = true
export async function getDefaultTemplate(): Promise<string | null> { return call('getDefaultTemplate') }
export async function setDefaultTemplate(id: string): Promise<string | null> { return call('setDefaultTemplate', id) }
/** Replaces the client's plan with a template; refused once a workout was logged on it. */
export async function applyProgramTemplate(athleteId: string, id: string): Promise<void> { await call('applyProgramTemplate', athleteId, id) }

// coach videos
export const canUseVideos = true
export async function loadExercises(): Promise<Exercise[]> { return allExercises() }
export async function listExerciseVideos(exerciseId?: string): Promise<ExerciseVideo[]> { return call('listExerciseVideos', exerciseId ?? null) }
export async function addYoutubeVideo(exerciseId: string, link: string, title: string): Promise<ExerciseVideo> { return call('addYoutubeVideo', exerciseId, link, title) }
export async function deleteExerciseVideo(id: string): Promise<void> { await call('deleteExerciseVideo', id) }
/** Uploads a video straight from the phone (raw body, streamed to storage) with progress. */
export function uploadExerciseVideo(exerciseId: string, file: File, title: string, onProgress?: (pct: number) => void): Promise<ExerciseVideo> {
  return new Promise((resolve, reject) => {
    const type = file.type || (file.name.toLowerCase().endsWith('.mov') ? 'video/quicktime' : 'video/mp4')
    const xhr = new XMLHttpRequest()
    xhr.open('POST', `/api/video?exercise=${encodeURIComponent(exerciseId)}&title=${encodeURIComponent(title)}`)
    xhr.setRequestHeader('content-type', type)
    xhr.setRequestHeader('x-hs', '1')
    xhr.upload.onprogress = (e) => { if (e.lengthComputable && onProgress) onProgress(Math.round((e.loaded / e.total) * 100)) }
    xhr.onload = () => {
      let body: { data?: ExerciseVideo; error?: string } = {}
      try { body = JSON.parse(xhr.responseText) } catch { /* empty */ }
      if (xhr.status >= 200 && xhr.status < 300 && body.data) resolve(body.data)
      else reject(new Error(body.error ?? `Erro ${xhr.status}`))
    }
    xhr.onerror = () => reject(new Error('Falha de conexão ao enviar o vídeo'))
    xhr.send(file)
  })
}

/** Coach: e-mail and sign-up date of a client. */
export async function getClientOverview(athleteId: string): Promise<{ email: string | null; joined_at: string | null }> { return call('getClientOverview', athleteId) }

// initial questionnaire
export const canUseIntake = true
export async function getIntake(athleteId: string): Promise<import('./intake').IntakeRecord | null> { return call('getIntake', athleteId) }
export async function saveIntake(answers: import('./intake').IntakeAnswers): Promise<void> { await call('saveIntake', answers) }

// personal invites & client accounts
export const canManageClients = true
export interface InviteRow { code: string; name: string; created_at: string; used_at: string | null; used_by_name: string | null }
/** Public: what an invite link is (personal / general, invitee name, already used). */
export async function getInviteInfo(code: string): Promise<{ valid: boolean; used?: boolean; personal?: boolean; name?: string; coach?: string } | null> {
  try { return (await apiFetch(`invite?code=${encodeURIComponent(code)}`)).data as { valid: boolean } } catch { return null }
}
export async function listInvites(): Promise<InviteRow[]> { return call('listInvites') }
export async function createInvite(name: string): Promise<InviteRow> { return call('createInvite', name) }
export async function revokeInvite(code: string): Promise<void> { await call('revokeInvite', code) }
export async function getGeneralLink(): Promise<{ enabled: boolean; code: string } | null> { return call('getGeneralLink') }
export async function setGeneralLink(enabled: boolean): Promise<boolean> { return call('setGeneralLink', enabled) }
export async function setClientFrozen(athleteId: string, frozen: boolean): Promise<string | null> { return call('setClientFrozen', athleteId, frozen) }
/** Permanently deletes the client's account and all their data. */
export async function deleteClient(athleteId: string): Promise<void> { await call('deleteClient', athleteId) }

// menstrual cycle (opt-in)
export const canUseCycle = true
export async function getCycle(athleteId: string): Promise<import('./cycle').CycleData | null> { return call('getCycle', athleteId) }
export async function saveCycleSettings(s: Omit<import('./cycle').CycleSettings, 'updated_at'>): Promise<void> { await call('saveCycleSettings', s) }
export async function logPeriod(start: string, end?: string | null): Promise<import('./cycle').CyclePeriod> { return call('logPeriod', start, end ?? null) }
export async function deletePeriod(id: string): Promise<void> { await call('deletePeriod', id) }

// coach's own exercises
export const canUseCustomExercises = true
export async function saveCustomExercise(id: string | null, d: import('./types').CustomExerciseInput): Promise<Exercise> { return call('saveCustomExercise', id, d) }
/** 'hidden' when a client already used it (history is kept), otherwise 'deleted'. */
export async function deleteCustomExercise(id: string): Promise<'deleted' | 'hidden'> { return call('deleteCustomExercise', id) }
export async function setExerciseHidden(id: string, hidden: boolean): Promise<void> { await call('setExerciseHidden', id, hidden) }

/** Shrinks a phone photo (max 1280 px, JPEG) before upload; keeps the original if the browser cannot decode it. */
async function shrinkImage(file: File): Promise<File> {
  if (typeof document === 'undefined' || typeof createImageBitmap !== 'function') return file
  try {
    const bmp = await createImageBitmap(file)
    const scale = Math.min(1, 1280 / Math.max(bmp.width, bmp.height))
    const c = document.createElement('canvas')
    c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale)
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height)
    const blob = await new Promise<Blob | null>((res) => c.toBlob(res, 'image/jpeg', 0.85))
    return blob ? new File([blob], 'exercise.jpg', { type: 'image/jpeg' }) : file
  } catch { return file }
}
export async function uploadExerciseImage(file: File): Promise<string> {
  const form = new FormData()
  form.append('file', await shrinkImage(file))
  const res = await fetch('/api/exercise-image', { method: 'POST', body: form, credentials: 'same-origin', headers: { 'x-hs': '1' } })
  const data = await res.json().catch(() => ({})) as { data?: string; error?: string }
  if (!res.ok || !data.data) throw new Error(data.error ?? 'Falha ao enviar a foto')
  return data.data
}

// planned load per set + day order
export const canUseSetLoads = true
/** Saves the new order of a day's exercises (ids in order) in one request. */
export async function reorderDay(dayId: string, ids: string[]): Promise<void> { await call('reorderDay', dayId, ids) }

// tick a workout as done (athlete or coach)
export const canMarkDone = true
export async function markDayDone(p: { athleteId: string; dayId: string; week: number }): Promise<WorkoutSession> { return call('markDayDone', p) }
export async function unmarkDayDone(sessionId: string): Promise<void> { await call('unmarkDayDone', sessionId) }
/** Removing a logged exercise keeps its sets in the history. */
export const keepsRemovedHistory = true
export const canStandardize = true
/** dryRun = true only previews; false applies to every client's active plan. */
export async function standardizePlans(dryRun: boolean): Promise<import('./types').StandardizeReport[]> { return call('standardizePlans', dryRun) }
