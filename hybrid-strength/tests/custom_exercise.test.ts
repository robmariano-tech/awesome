import { describe, expect, it } from 'vitest'
import { MUSCLE_ORDER, MUSCLE_STORE, muscleKey } from '../src/lib/muscles'

describe('coach-created exercises', () => {
  it('every muscle the coach can pick maps back to the same muscle group (body map, volume, recovery)', () => {
    for (const k of MUSCLE_ORDER) expect(muscleKey(MUSCLE_STORE[k]), k).toBe(k)
  })
})
