import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { numbersIn } from '../../../shared/poe2/build-tools'
import { pathTable } from '../../../shared/poe2/paths'
import type { CharacterShot } from '../../../shared/poe2/live'
import { sinceNewPieces } from '../../../shared/poe2/live/character-shots'
import type { ClassNameId } from '../../../shared/poe2/class-names'
import { parsePob2Xml } from '../build/pob-parser'
import { getPobEngineResourcePaths } from '../engine/pob-engine-paths'
import { loadPassivePoints } from '../live/passive-points'
import { PRETEND_XML } from '../swap/swap-pretend.test-support'
import { withWorkshop } from './build-tools-pretend.test-support'
import type { PersonNow } from './choose-build'
import { worstProblem } from './review-items'

beforeEach(() => void vi.spyOn(console, 'error').mockImplementation(() => {}))
afterEach(() => void vi.restoreAllMocks())

const MINUTE = 60_000
const shot = (
  at: number,
  why: CharacterShot['why'],
  numbers: CharacterShot['numbers'],
  damageOf: CharacterShot['damageOf'] = 'player'
): CharacterShot => ({ at, why, level: 42, pieces: 1, numbers, damageOf })

it('compares with the moment before the pieces kept together, not before the last of them', () => {
  const shots = [
    shot(0, 'first', { life: 900 }),
    shot(200 * MINUTE, 'level', { life: 1000 }),
    shot(300 * MINUTE, 'piece', { life: 1100 }),
    shot(302 * MINUTE, 'piece', { life: 1200 })
  ]
  expect(sinceNewPieces(shots)?.before?.numbers.life).toBe(1000)
  expect(sinceNewPieces(shots.slice(0, 1))).toMatchObject({ before: null })
  // With another build the skills are others.
  const other = [...shots, shot(303 * MINUTE, 'build', { life: 5 })]
  expect(sinceNewPieces(other)).toMatchObject({ before: null, now: { numbers: { life: 5 } } })
})

async function person(level = 42): Promise<Exclude<PersonNow, string>> {
  const build = parsePob2Xml(PRETEND_XML, { kind: 'code', importedAt: '2026-01-01T00:00:00Z' })
  return {
    own: {
      level,
      taken: [],
      className: 'witch' as ClassNameId,
      pieces: [
        {
          slot: 'Ring 1',
          text: 'Rarity: Rare\nNew Loop\nSapphire Ring\n--------\n+55 to maximum Life'
        }
      ],
      points: await loadPassivePoints(getPobEngineResourcePaths().pobRoot)
    },
    saved: { build, xml: PRETEND_XML },
    stage: { spec: 2, itemSet: 1, skillSet: 2 },
    buildName: 'Pretend'
  }
}

it('answers with before and now, the worst problem and the pieces that are missing', async () => {
  const change = {
    before: shot(0, 'first', { life: 1000, fire: 10, damage: 50 }),
    now: shot(MINUTE, 'piece', { life: 1200, fire: 30, damage: 900 }, 'minions')
  }
  await withWorkshop(
    async ({ ask }) => {
      const { ok, text } = await ask('review_items', {})
      expect(ok, text).toBe(true)
      const table = numbersIn(text)!
      expect(table.now.values).toMatchObject({ life: 1000, fire_resistance: 10 })
      expect(table.options[0]?.values).toMatchObject({ life: 1200, fire_resistance: 30 })
      // The damage of minions is not told as a change of the player's own.
      const { changed } = pathTable(table.now, table.options)
      expect(changed.map(({ id, cells }) => [id, cells[0]?.change])).toEqual([
        ['total_dps', null],
        ['life', 200],
        ['fire_resistance', 20]
      ])
      expect(text).toContain('Items not known to the app: Weapon 2.')
      // The step is against the problem, and not to copy one more piece.
      expect(text).toContain('one single step to take against it')
      expect(text).toContain('Ctrl+C')
    },
    { person: await person(), change }
  )
})

it('never invents a before', async () =>
  withWorkshop(
    async ({ ask }) => {
      const { ok, text } = await ask('review_items', {})
      expect(ok, text).toBe(true)
      expect(numbersIn(text)?.options).toEqual([])
      expect(text).toContain('How they were before these items is not informed')
    },
    { person: await person() }
  ))

it('says how to copy the pieces when none is known', () =>
  withWorkshop(
    async ({ ask }) => {
      const { ok, text } = await ask('review_items', {})
      expect(ok).toBe(false)
      expect(text).toContain('Conferir minhas peças')
    },
    { person: 'no-pieces' }
  ))

const stats = (fire: number | null, chaos = 0) => ({
  stats: Object({
    resistances: {
      fire: { value: fire },
      cold: { value: fire === null ? null : 75 },
      lightning: { value: fire === null ? null : 75 },
      chaos: { value: chaos }
    }
  })
})

it.each([
  ['what cannot be used, first', stats(-20), 80, ['It is short of 12 Strength.'], '12 Strength'],
  [
    'a resistance under the limit at the end',
    stats(53),
    80,
    [],
    'Fire resistance is 53%, 22 short'
  ],
  ['nothing, for the same one in the campaign', stats(53), 12, [], 'None found.'],
  ['a resistance below zero in the campaign', stats(-9), 12, [], '9 short of 0%'],
  ['chaos only after the others', stats(75, -30), 80, [], 'Chaos resistance is -30%'],
  ['that the resistances are not known', stats(null), 40, [], 'not informed']
])('finds %s', (_, measured, level, short, expected) => {
  expect(worstProblem(measured, { level, short, change: null })).toContain(expected)
})
