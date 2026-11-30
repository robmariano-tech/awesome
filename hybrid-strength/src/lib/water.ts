// Hydration goal and reminders — pure functions, unit tested.
import type { GoalType } from './types'

export const DEFAULT_GOAL_ML = 2000

/**
 * Daily water goal:
 *  - 35 ml per kg of body weight (common sports-nutrition guideline)
 *  - +500 ml on training days (sweat losses of a ~1 h strength session)
 *  - +250 ml when the goal is fat loss (higher-protein diets / satiety)
 *  - rounded to 50 ml and kept between 1.5 L and 4.5 L
 * Without a recorded weight we fall back to 2 L (+500 ml on training days).
 */
export function waterGoalMl(weightKg: number | null | undefined, trainingDay: boolean, goal?: GoalType | null): number {
  let ml = weightKg && weightKg > 0 ? weightKg * 35 : DEFAULT_GOAL_ML
  if (trainingDay) ml += 500
  if (goal === 'lose_fat') ml += 250
  ml = Math.round(ml / 50) * 50
  return Math.max(1500, Math.min(4500, ml))
}

/** Share of the goal she should have reached by now (drinking spread from 7:00 to 21:00). */
export function expectedShare(now: Date): number {
  const h = now.getHours() + now.getMinutes() / 60
  if (h <= 7) return 0
  if (h >= 21) return 1
  return (h - 7) / 14
}

export type WaterStatus = 'done' | 'on_track' | 'behind' | 'early'

export function waterStatus(ml: number, goal: number, now = new Date()): { status: WaterStatus; missingNow: number } {
  if (ml >= goal) return { status: 'done', missingNow: 0 }
  const expected = Math.round(goal * expectedShare(now))
  if (expected === 0) return { status: 'early', missingNow: 0 }
  const missing = expected - ml
  return missing > 300 ? { status: 'behind', missingNow: Math.ceil(missing / 50) * 50 } : { status: 'on_track', missingNow: 0 }
}
