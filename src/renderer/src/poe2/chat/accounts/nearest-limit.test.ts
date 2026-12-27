import { describe, expect, it } from 'vitest'
import { limitLevel, nearestLimit } from './nearest-limit'

const limits = (fiveHours: number | null | undefined, week: number | null | undefined) => {
  const limit = (usedPercent: number | null | undefined) =>
    usedPercent === undefined ? null : { usedPercent, resetsAt: null }
  return { fiveHours: limit(fiveHours), week: limit(week), readAt: null, state: 'ok' as const }
}

describe('the limit on the button', () => {
  it('is the one closest to its end', () => {
    expect(nearestLimit(limits(42, 18))).toEqual({ which: 'fiveHours', used: 42 })
    expect(nearestLimit(limits(42, 88.9))).toEqual({ which: 'week', used: 88 })
  })

  it('uses the only one that is known and never makes up a zero', () => {
    expect(nearestLimit(limits(null, 5))).toEqual({ which: 'week', used: 5 })
    expect(nearestLimit(limits(0, undefined))).toEqual({ which: 'fiveHours', used: 0 })
    expect(nearestLimit(limits(null, undefined))).toBeNull()
  })

  it('says nothing of a limit that already started over', () => {
    const over = { usedPercent: 100, resetsAt: 1_000 }
    const week = { usedPercent: 40, resetsAt: 9_000 }
    const both = { fiveHours: over, week, readAt: 0, state: 'ok' as const }
    expect(nearestLimit(both, 999)).toEqual({ which: 'fiveHours', used: 100 })
    expect(nearestLimit(both, 1_000)).toEqual({ which: 'week', used: 40 })
    expect(nearestLimit({ ...both, week: null }, 1_000)).toBeNull()
  })

  it('asks for attention from 75% and warns from 90%', () => {
    expect([null, 74, 75, 89, 90].map(limitLevel)).toEqual([
      'usual',
      'usual',
      'attention',
      'attention',
      'alert'
    ])
  })
})
