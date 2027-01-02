import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { ImproveStep } from '../../../shared/poe2/improve'
import {
  BOW_RANGER,
  gem,
  HAMMER_WARRIOR,
  HIGH_LICH,
  LOW_MERCENARY,
  SNIPER_WITCH,
  SPARK_WITCH,
  UNKNOWN_SKILL
} from '../engine/wish-builds.test-support'
import { openRealImprove, type RealImprove } from './improve-real.test-support'

const BROKEN = ['attribute', 'spirit', 'resistance', 'empty', 'charm', 'socket']
const stageOf = (step: ImproveStep): number => {
  const { kind } = step
  // A socket the engine has nothing to say of only closes the list.
  if (step.kind === 'socket' && !step.wishes) {
    return 3
  }
  return BROKEN.includes(kind) ? 0 : kind === 'piece' ? 2 : 1
}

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
      const { steps, about, pieces = [] } = state
      expect(pieces.length).toBeGreaterThan(0)
      for (const { slot, status, lines, search } of pieces) {
        expect(slot).not.toMatch(/^(?:Flask|Charm)/)
        expect(status === 'wishes').toBe(search !== null)
        expect(status === 'unique' || lines.length > 0 || status !== 'good').toBe(true)
      }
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

  it('measures the weapon of the other set with it in hand', async () => {
    const bare = [
      ...(['Weapon 2', 'Helmet', 'Body Armour', 'Gloves', 'Boots', 'Belt'] as const),
      ...(['Amulet', 'Ring 1', 'Ring 2'] as const)
    ]
    const wand = (...lines: readonly string[]): string =>
      [
        'Item Class: Wands\nRarity: Rare\nRune Branch\nWithered Wand',
        'Item Level: 80',
        lines.join('\n')
      ].join('\n--------\n')
    const stage = { spec: 1, itemSet: 1, mainSocketGroup: 1 }
    const pieces = [
      { slot: 'Weapon 1', text: wand('28% increased Cast Speed') } as const,
      { slot: 'Weapon 1 Swap', text: wand('+4 to Level of all Chaos Spell Skills') } as const
    ]
    const own = { stage, level: 94, points: null, pieces }
    const { state } = await real.improve(HIGH_LICH, { character: 'one', own, bare, point: null })
    const of = (slot: string) => state.pieces?.find((one) => one.slot === slot)
    expect(of('Weapon 1')?.lines).toMatchObject([
      { line: '28% increased Cast Speed', gives: { what: 'damage' } }
    ])
    expect(of('Weapon 1 Swap')).toMatchObject({
      lines: [
        { line: '+4 to Level of all Chaos Spell Skills', is: 'holds', gives: { what: 'damage' } }
      ]
    })
  }, 300_000)

  it('asks nothing for a main skill still to come, and says what the others lack', async () => {
    // All they wear is one belt, so that nothing else is not known.
    const bare = [
      ...(['Weapon 1', 'Weapon 2', 'Helmet', 'Body Armour', 'Gloves', 'Boots'] as const),
      ...(['Amulet', 'Ring 1', 'Ring 2'] as const)
    ]
    const skill = (inside: string): string =>
      `<Skill enabled="true" mainActiveSkill="1">${inside}</Skill>`
    const withSkills = (...gems: readonly string[]): string =>
      HAMMER_WARRIOR.replace(/<Skill enabled.*<\/Skill>/, gems.map(skill).join('')).replace(
        / nodes="[^"]*"/,
        ' nodes="47175"'
      )
    const brokenAt = async (level: number, ...gems: readonly string[]) => {
      const text = 'Item Class: Belts\nRarity: Normal\nRawhide Belt\n--------\nItem Level: 1'
      const stage = { spec: 1, itemSet: 1, mainSocketGroup: 1 }
      const own = { stage, level, points: null, pieces: [{ slot: 'Belt', text } as const] }
      const { state } = await real.improve(withSkills(...gems), {
        character: 'one',
        own,
        bare,
        point: null
      })
      return state.steps.filter(
        (one) => one.kind === 'spirit' || (one.kind === 'attribute' && one.attribute === 'int')
      )
    }
    // Without a point taken a warrior lacks the intelligence that both ask, and only one of them is of today.
    expect(await brokenAt(30, gem('Comet', 'Comet', 12), gem('Spark', 'Spark', 12))).toMatchObject([
      { kind: 'attribute', attribute: 'int', by: { gem: 'Spark' } }
    ])
    const mage = gem('Skeletal Frost Mage', 'SkeletalFrostMage', 12)
    expect(await brokenAt(12, mage)).toEqual([])
  }, 300_000)
})
