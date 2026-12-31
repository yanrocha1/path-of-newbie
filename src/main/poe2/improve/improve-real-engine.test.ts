import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { ImproveStep } from '../../../shared/poe2/improve'
import {
  BOW_RANGER,
  HIGH_LICH,
  LOW_MERCENARY,
  SNIPER_WITCH,
  SPARK_WITCH,
  UNKNOWN_SKILL
} from '../engine/wish-builds.test-support'
import { openRealImprove, type RealImprove } from './improve-real.test-support'

const BROKEN = ['attribute', 'spirit', 'resistance', 'empty', 'charm', 'socket']
const stageOf = ({ kind }: ImproveStep): number =>
  BROKEN.includes(kind) ? 0 : kind === 'piece' ? 2 : 1

// The bundled Lua runtime is Windows DLLs, so nothing outside Windows can load it.
describe.runIf(process.platform === 'win32')('what to improve, with the real engine', () => {
  let real: RealImprove
  beforeAll(async () => {
    real = await openRealImprove()
  })
  afterAll(() => real.close())

  it.each([
    ['attack with a weapon', BOW_RANGER, true],
    ['spell', SPARK_WITCH, true],
    ['minions', SNIPER_WITCH, true],
    ['damage over time', HIGH_LICH, true],
    ['low in the campaign', LOW_MERCENARY, true],
    ['a skill the engine does not know', UNKNOWN_SKILL, false]
  ])(
    '%s',
    async (_name, xml, knowsDamage) => {
      const { news, state } = await real.improve(xml)
      const { steps, about } = state
      expect(steps.length).toBeGreaterThan(0)
      expect(steps.length).toBeLessThanOrEqual(5)
      expect(steps.map(stageOf)).toEqual(steps.map(stageOf).toSorted())
      expect(about.unknownDamage === null).toBe(knowsDamage)
      const [first] = news
      expect(first).toMatchObject({ status: 'working', stage: 'broken' })
      for (const step of steps) {
        if (step.kind === 'plan') {
          const { before, after, lacks } = step.card
          const isShort = steps.some(({ kind }) => kind === 'attribute' || kind === 'spirit')
          expect(isShort || Object.keys(lacks).length === 0).toBe(true)
          for (const element of ['fire', 'cold', 'lightning'] as const) {
            expect(after[element]).toBeGreaterThanOrEqual(Math.min(before[element] ?? 0, 75))
          }
        }
        if (step.kind === 'piece') {
          expect(step.buy.wishes.length).toBeGreaterThan(0)
          expect(knowsDamage || !step.buy.slot.startsWith('Weapon 1')).toBe(true)
        }
      }
    },
    300_000
  )
})
