// Session perceived-intensity scale, asked when a workout is finished.
import type { WorkoutSession } from './types'

export type Intensity = NonNullable<WorkoutSession['intensity']>
export const INTENSITY: { key: Intensity; emoji: string; label: string }[] = [
  { key: 'hard', emoji: '🥵', label: 'Muito intenso' },
  { key: 'moderate', emoji: '👌🏽', label: 'Moderado' },
  { key: 'easy', emoji: '😤', label: 'Muito fraco' },
]
export const intensityOf = (k: WorkoutSession['intensity']) => INTENSITY.find((x) => x.key === k) ?? null
