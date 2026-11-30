// Localised exercise text (Portuguese is stored on the row, English in `en`).
import { getLang, pick, tr } from './i18n'
import type { Exercise } from './types'

export function exName(e: Exercise): string {
  return getLang() === 'en' ? (e.en?.name || e.name_en || e.name_pt) : e.name_pt
}

export function exText(e: Exercise) {
  return {
    description: pick(e.description, e.en?.description),
    technique: pick(e.technique, e.en?.technique),
    mistakes: pick(e.common_mistakes, e.en?.common_mistakes),
  }
}

export function exMuscles(e: Exercise) {
  return {
    primary: pick(e.muscles_primary, e.en?.muscles_primary),
    secondary: pick(e.muscles_secondary, e.en?.muscles_secondary),
    equipment: pick(e.equipment, e.en?.equipment),
    level: e.level ? (getLang() === 'en' ? (e.en?.level ?? tr(e.level)) : e.level) : undefined,
  }
}
