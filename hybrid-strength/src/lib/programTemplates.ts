// Ready-made 8-week programs (3 sessions/week) the coach can assign.
import data from '../data/programTemplates.json'
import { getLang, tr } from './i18n'

export interface TemplateExercise { slug: string; position: number; sets: number; reps_min: number; reps_max: number; per_side: boolean; rest_seconds: number }
export interface TemplateDay { position: number; code: string; name: string; focus: string; weekday: number; exercises: TemplateExercise[] }
export interface ProgramTemplate { id: string; name: string; name_en: string; level: string; description: string; description_en: string; days: TemplateDay[] }

export const PROGRAM_TEMPLATES: ProgramTemplate[] = data.templates as ProgramTemplate[]
export const DEFAULT_TEMPLATE_ID = 'glutes'

export const templateName = (t: ProgramTemplate) => (getLang() === 'en' ? t.name_en : t.name)
export const templateDescription = (t: ProgramTemplate) => (getLang() === 'en' ? t.description_en : t.description)
export const templateLevel = (t: ProgramTemplate) => tr(t.level)
export const templateById = (id: string | null | undefined) => PROGRAM_TEMPLATES.find((t) => t.id === id) ?? null
