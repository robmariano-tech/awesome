// HYBRID standard: every workout has 8 exercises —
// 1 mobility/activation, 6 in the main block (strength / the client's goal), 1 cardio finisher (15 min).
import type { Exercise } from './types'

export type Block = 'mobility' | 'main' | 'cardio'
export const STANDARD_TOTAL = 8
export const STANDARD_MAIN = 6
export const CARDIO_MINUTES = 15

export const BLOCK_LABEL: Record<Block, string> = { mobility: 'Mobilidade e ativação', main: 'Bloco principal', cardio: 'Cardio final' }
const RANK: Record<Block, number> = { mobility: 0, main: 1, cardio: 2 }

export function blockOf(ex: Pick<Exercise, 'category'> | undefined): Block {
  return ex?.category === 'mobility' ? 'mobility' : ex?.category === 'cardio' ? 'cardio' : 'main'
}

/** Block headers only make sense once a day has a warm-up or a finisher. */
export function hasBlocks(blocks: Block[]): boolean {
  return blocks.some((b) => b !== 'main')
}

/** Stable order: mobility first, main block, cardio last (relative order kept inside each block). */
export function orderByBlock<T>(items: T[], block: (x: T) => Block): T[] {
  return items.map((x, i) => ({ x, i })).sort((a, b) => RANK[block(a.x)] - RANK[block(b.x)] || a.i - b.i).map((o) => o.x)
}

/** True when the day follows the standard: mobility + 6 main + cardio, in that order. */
export function isStandardDay(blocks: Block[]): boolean {
  return blocks.length === STANDARD_TOTAL && blocks[0] === 'mobility' && blocks[STANDARD_TOTAL - 1] === 'cardio'
    && blocks.slice(1, STANDARD_TOTAL - 1).every((b) => b === 'main')
}

/** Default prescription for a new exercise added to a day. */
export function defaultPrescription(block: Block) {
  if (block === 'cardio') return { sets: 1, reps_min: CARDIO_MINUTES, reps_max: CARDIO_MINUTES, rest_seconds: 0 }
  if (block === 'mobility') return { sets: 2, reps_min: 8, reps_max: 10, rest_seconds: 0 }
  return { sets: 3, reps_min: 10, reps_max: 12, rest_seconds: 90 }
}
