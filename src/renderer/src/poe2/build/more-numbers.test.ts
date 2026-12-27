import { describe, expect, it } from 'vitest'
import type { Poe2CalculatedStats } from '../../../../shared/poe2/engine'
import { moreNumbers } from './more-numbers'

const none = { value: null, overCap: null, max: null }

function stats(spiritUnreserved: number | null): Poe2CalculatedStats {
  return {
    resources: { mana: 346.6, spirit: 36, spiritUnreserved },
    attributes: { str: 19, dex: null, int: 99, reqStr: 20, reqDex: null, reqInt: 99 },
    defences: { totalEhp: 1088.6 },
    resistances: {
      fire: { value: 75, overCap: 12, max: 75 },
      cold: none,
      lightning: none,
      chaos: none
    }
  } as unknown as Poe2CalculatedStats
}

describe('moreNumbers', () => {
  it('rounds what is known and leaves the rest unknown, never zero', () => {
    const more = moreNumbers(stats(6))
    expect(more).toMatchObject({ mana: 347, spirit: { free: 6, all: 36 }, effectiveLife: 1089 })
    expect(more.attributes).toEqual({ strength: 19, dexterity: null, intelligence: 99 })
    expect(more.short).toEqual(['str'])
    expect(more.limits.fire).toEqual({ max: 75, over: 12 })
    expect(more.limits.cold).toEqual({ max: null, over: 0 })
    expect(moreNumbers(stats(null)).spirit).toBeNull()
  })
})
