export type Role = 'athlete' | 'coach'

export interface Profile {
  id: string
  role: Role
  full_name: string
  created_at: string
  /** Athlete paused by the coach (self-hosted version) */
  frozen?: boolean
}

export interface AthleteProfile {
  id: string
  coach_id: string | null
  age: number | null
  height_cm: number | null
  training_level: string | null
  injuries: string | null
  goal: string | null
  goal_type?: GoalType | null
  /** Set when the coach paused this client */
  frozen_at?: string | null
}

export type GoalType = 'lose_fat' | 'gain_muscle' | 'recomp' | 'performance'

export type Tracking = 'weight' | 'bodyweight' | 'time'
export type ExerciseCategory = 'gym' | 'bodyweight' | 'functional' | 'home' | 'mobility' | 'cardio'

export const CATEGORY_LABEL: Record<ExerciseCategory, string> = {
  gym: 'Academia', bodyweight: 'Peso corporal', functional: 'Funcional', home: 'Em casa', mobility: 'Mobilidade', cardio: 'Cardio',
}

export interface Exercise {
  id: string
  slug: string
  name_pt: string
  name_en: string
  description: string
  technique: string[]
  muscles_primary: string[]
  muscles_secondary: string[]
  common_mistakes: string[]
  images: string[]
  image_is_illustration: boolean
  equipment: string
  tracking: Tracking
  load_increment_kg: number
  category?: ExerciseCategory
  level?: string
  /** Created by the coach (self-hosted version) */
  custom?: boolean
  /** Hidden from the library by the coach (still shown where already in a plan) */
  hidden?: boolean
  /** Storage refs of the coach's uploaded photos (custom exercises) */
  image_refs?: string[]
  /** English version of the text fields (library data) */
  en?: {
    name: string
    description: string
    technique: string[]
    common_mistakes: string[]
    muscles_primary: string[]
    muscles_secondary: string[]
    equipment: string
    level?: string
  }
}

export interface Program {
  id: string
  athlete_id: string
  name: string
  start_date: string
  weeks: number
  active: boolean
}

export interface ProgramPhase {
  id: string
  program_id: string
  week_from: number
  week_to: number
  rir_min: number
  rir_max: number
  label: string
}

export interface ProgramDay {
  id: string
  program_id: string
  position: number
  code: string
  name: string
  focus: string
  weekday: number
}

export interface ProgramExercise {
  id: string
  day_id: string
  exercise_id: string
  position: number
  sets: number
  reps_min: number
  reps_max: number
  per_side: boolean
  rest_seconds: number
  target_load_kg: number | null
  /** Planned kg per set (index 0 = set 1); null entries = no plan for that set */
  set_loads?: (number | null)[] | null
  coach_notes: string
  /** Set when the athlete changed the coach's plan */
  athlete_change?: 'swapped' | 'added' | null
  original_exercise_id?: string | null
}

export interface WorkoutSession {
  id: string
  athlete_id: string
  program_id: string
  program_day_id: string
  week_number: number
  status: 'in_progress' | 'completed'
  started_at: string
  completed_at: string | null
  athlete_notes: string
  /** Perceived intensity of the whole session (asked when finishing) */
  intensity?: 'hard' | 'moderate' | 'easy' | null
  /** Set when the workout was ticked as done without logging it in the app */
  marked_by?: 'athlete' | 'coach' | null
}

export interface SetRecord {
  id: string
  session_id: string
  athlete_id: string
  program_exercise_id: string
  exercise_id: string
  set_number: number
  weight_kg: number | null
  reps: number | null
  completed: boolean
  updated_at?: string
}

export interface ExerciseFeedback {
  id: string
  session_id: string
  athlete_id: string
  program_exercise_id: string
  rir: number | null
  technique_ok: boolean
}

export interface BodyMeasurement {
  id: string
  athlete_id: string
  measured_on: string
  weight_kg: number | null
  waist_cm: number | null
  hip_cm: number | null
  thigh_cm: number | null
  chest_cm?: number | null
  arm_cm?: number | null
  photo_path: string | null
  notes: string
  created_at: string
}

export interface CoachNote {
  id: string
  athlete_id: string
  coach_id: string
  week_number: number | null
  body: string
  created_at: string
}

export interface ChatMessage {
  id: string
  athlete_id: string
  sender: 'coach' | 'athlete'
  body: string
  created_at: string
  read_at: string | null
}

export interface Announcement {
  id: string
  title: string
  body: string
  pinned: boolean
  created_at: string
}

export interface WaterLog {
  id: string
  athlete_id: string
  day: string
  ml: number
  updated_at?: string
}

/** Everything about one athlete that the screens need. */
export interface AthleteData {
  athleteId: string
  profile: Profile
  athlete: AthleteProfile
  program: Program | null
  phases: ProgramPhase[]
  days: ProgramDay[]
  programExercises: ProgramExercise[]
  exercises: Exercise[]
  sessions: WorkoutSession[]
  sets: SetRecord[]
  feedback: ExerciseFeedback[]
  measurements: BodyMeasurement[]
  /** Days / exercises of previous plans (kept so old workouts still show in the history) */
  archivedDays?: ProgramDay[]
  archivedProgramExercises?: ProgramExercise[]
  notes: CoachNote[]
  water: WaterLog[]
}

/** A coach's own demo video for an exercise (uploaded from the phone or a YouTube link). */
export interface ExerciseVideo {
  id: string
  exercise_id: string
  kind: 'upload' | 'youtube'
  title: string
  url: string
  youtube_id: string | null
  created_at: string
}

/** What the coach fills in to create / edit an exercise. */
export interface CustomExerciseInput {
  name_pt: string
  name_en: string
  category: ExerciseCategory
  equipment: string
  tracking: Tracking
  load_increment_kg: number
  muscles_primary: string[]
  muscles_secondary: string[]
  description: string
  technique: string[]
  common_mistakes: string[]
  /** storage refs */
  images: string[]
}

/** Result of bringing a client's active plan to the HYBRID standard (8 exercises per workout). */
export interface StandardizeReport {
  athleteId: string; name: string; program: string
  status: 'ok' | 'pending' | 'updated' | 'in_progress'
  days: { dayId: string; name: string; before: number; add: string[]; remove: string[] }[]
}
