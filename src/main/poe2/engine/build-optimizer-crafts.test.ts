import { describe, expect, it } from 'vitest'
import { UNCHANGED_PLAN, type Poe2MeasuredPlan } from '../../../shared/poe2/engine'
import { CraftChoice } from './build-optimizer-crafts'
import type { MeasurePlans } from './build-optimizer-prune'
import type { SendToEngine } from './pob-engine-readings'

const gain = { hits: 0, damage: 0, toughness: 0, manaCost: 0, spiritUsed: 0 }
const plan = { gain, worse: [], lacks: [], plan: UNCHANGED_PLAN } as unknown as Poe2MeasuredPlan
const measure: MeasurePlans = async (plans) => plans.map((one) => ({ ...plan, plan: one }))

/** Dynamism changes no number, Stimulants does, and Chakra gives more than both. */
const othersFor = async (anointNow: string | null): Promise<readonly (string | null)[]> => {
  const names = ['Chakra', 'Stimulants', 'Dynamism']
  const send: SendToEngine = async ({ op }) => {
    if (op === 'anointValues') {
      return { ok: true, anoints: names.map((name) => ({ name, gain })) }
    }
    return {
      ok: true,
      anointNow,
      anoints: names.map((name, at) => ({ name, effect: at + 2 })),
      effects: [{ hits: 100 }, { hits: 120 }, { hits: 110 }, { hits: 100 }]
    }
  }
  const crafts = await CraftChoice.read(send, { goal: 'damage', anoint: true }, false)
  const others = await crafts.otherAnoints(plan, { measure, net: () => 0 })
  return others.map(({ anoint }) => anoint)
}

describe('otherAnoints', () => {
  it('leaves an anointment that PoB2 gives no number to where the person put it', async () => {
    expect(await othersFor('Dynamism')).toEqual([])
    expect(await othersFor('Stimulants')).toEqual(['Chakra'])
    expect(await othersFor(null)).toEqual(['Chakra', 'Stimulants'])
  })
})
