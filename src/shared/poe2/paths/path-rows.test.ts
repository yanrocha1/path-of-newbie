import { expect, it } from 'vitest'
import { pathNumbersIn, TABLE_NUMBERS, type PathNumbers, type TableValues } from './path-numbers'
import { numbersThatMatter, pathHighlights, pathTable, winsAndLosses } from './path-rows'

type Change = Partial<Omit<PathNumbers, 'values'>> & { readonly values?: Partial<TableValues> }

/** A made up character, with a number for everything. */
const made = ({ values, ...change }: Change = {}): PathNumbers => ({
  of: 'build',
  name: 'Guide',
  draft: '',
  level: 82,
  penalty: 60,
  skill: 'Spark',
  damageFrom: 'player',
  totalFrom: 'player',
  chaosImmune: false,
  notCounted: [],
  ...change,
  values: {
    total_dps: 50_000,
    main_skill_dps: 40_000,
    explosion_dps: null,
    life: 2000,
    energy_shield: 1000,
    effective_life: 9000,
    mana: 800,
    spirit_left: 0,
    max_physical_hit: 3000,
    max_fire_hit: 8000,
    max_cold_hit: 8000,
    max_lightning_hit: 8000,
    max_chaos_hit: 2500,
    fire_resistance: 75,
    cold_resistance: 75,
    lightning_resistance: 75,
    chaos_resistance: 10,
    strength: 50,
    dexterity: 60,
    intelligence: 300,
    ...values
  }
})
const IMMUNE = made({
  chaosImmune: true,
  values: { life: 1, energy_shield: 6000, chaos_resistance: 0 }
})
const row = (now: PathNumbers, then: PathNumbers, id: string) => {
  const { changed, rest } = pathTable(now, [then])
  const one = [...changed, ...rest].find((each) => each.id === id)!
  return { before: one.before, ...one.cells[0]! }
}
const changedIn = (now: PathNumbers, then: PathNumbers): readonly string[] =>
  pathTable(now, [then]).changed.map(({ id }) => id)

it('never takes the life of Chaos Inoculation for a gain or a loss', () => {
  const more = { ...IMMUNE, values: { ...IMMUNE.values, energy_shield: 7000, chaos_resistance: 5 } }
  expect(changedIn(IMMUNE, more)).toEqual(['energy_shield'])
  expect(pathHighlights(IMMUNE, more).map(({ id }) => id)).toContain('energy_shield')

  expect(pathTable(made(), [IMMUNE]).isInoculationApart).toBe(true)
  expect(row(made(), IMMUNE, 'life')).toMatchObject({ change: -1999, tone: null })
  expect(row(made(), IMMUNE, 'chaos_resistance')).toMatchObject({
    before: 10,
    value: 'immune',
    change: null
  })
  expect(winsAndLosses(made(), IMMUNE).worse).toEqual([])
  // Immune by something else, life still keeps it alive.
  expect(numbersThatMatter(made({ chaosImmune: true }))).toContain('life')
})

it('leaves Energy Shield out for whoever does not use it', () => {
  const little = made({ values: { life: 3000, energy_shield: 90 } })
  const more = made({ values: { life: 3000, energy_shield: 120 } })
  expect(changedIn(little, more)).not.toContain('energy_shield')
  expect(changedIn(little, made())).toContain('energy_shield')
  expect(numbersThatMatter(made({ values: { energy_shield: 0 } }))).not.toContain('energy_shield')
})

it('measures a build of minions by all of them, and never subtracts theirs from the player', () => {
  const minions = made({
    damageFrom: 'minion',
    totalFrom: 'minion',
    skill: 'Raise Zombie',
    values: { total_dps: 90_000, main_skill_dps: 9000 }
  })
  expect(numbersThatMatter(minions)).toContain('total_dps')
  expect(numbersThatMatter(minions)).not.toContain('main_skill_dps')
  const alone = made({ totalFrom: null, damageFrom: 'minion', values: { total_dps: null } })
  expect(numbersThatMatter(alone)).toContain('main_skill_dps')
  expect(numbersThatMatter(alone)).not.toContain('total_dps')

  const stronger = { ...minions, values: { ...minions.values, total_dps: 99_000 } }
  expect(row(minions, stronger, 'total_dps')).toMatchObject({ change: 9000, tone: 'gain' })
  expect(row(made(), minions, 'total_dps')).toMatchObject({ change: null, tone: null, same: false })
  expect(pathTable(made(), [minions]).isDamageApart).toBe(true)
})

it('shows the main skill once when it is all the damage, and Spirit only when it is short', () => {
  const only = made({ values: { main_skill_dps: 50_000, spirit_left: 12 } })
  expect(numbersThatMatter(only)).not.toContain('main_skill_dps')
  expect(numbersThatMatter(only)).not.toContain('spirit_left')
  expect(numbersThatMatter(made({ values: { spirit_left: -5 } }))).toContain('spirit_left')
})

it('gives what the engine did not calculate no change and no colour', () => {
  const [now, then] = [
    made({ values: { effective_life: null, mana: null } }),
    made({ values: { mana: null } })
  ]
  expect(row(now, then, 'effective_life')).toEqual({
    before: null,
    value: 9000,
    change: null,
    tone: null,
    same: false
  })
  expect(row(now, then, 'mana')).toMatchObject({ before: null, same: true })
  expect(winsAndLosses(now, then)).toEqual({ better: [], worse: [], unknown: ['effective_life'] })
})

it('puts the price of a path among the numbers in sight', () => {
  const then = made({ values: { total_dps: 80_000, mana: 900, cold_resistance: 20 } })
  expect(pathHighlights(made(), then).map(({ id, cells }) => [id, cells[0]!.tone])).toEqual([
    ['total_dps', 'gain'],
    ['effective_life', null],
    ['life', null],
    ['cold_resistance', 'loss']
  ])
})

it('says where a path wins and loses, without what nobody would notice', () => {
  const then = made({
    values: { total_dps: 60_000, life: 2001, cold_resistance: 74, strength: 10, spirit_left: 30 }
  })
  expect(winsAndLosses(made(), then)).toEqual({
    better: ['total_dps'],
    worse: ['cold_resistance'],
    unknown: []
  })
  const { changed, rest } = pathTable(made(), [then])
  expect(changed.map(({ id }) => id)).toEqual(['total_dps', 'life', 'cold_resistance', 'strength'])
  expect([...changed, ...rest].map(({ id }) => id).toSorted()).toEqual(
    // No explosion on either side, and so no line of it.
    TABLE_NUMBERS.filter((id) => id !== 'explosion_dps').toSorted()
  )
})

it('does not compare resistances taken with different penalties', () => {
  const now = made({ penalty: 20, values: { lightning_resistance: 60, chaos_resistance: 0 } })
  expect(row(now, made(), 'lightning_resistance')).toMatchObject({ change: null, tone: null })
  expect(row(now, made(), 'chaos_resistance')).toMatchObject({ change: 10, tone: 'gain' })
})

it('takes for not calculated whatever is no number in what it is given', () => {
  const odd = { values: { life: '9', mana: Number.NaN, effective_life: 7 }, level: 'x' }
  expect(pathNumbersIn(odd)).toMatchObject({
    level: null,
    values: { life: null, mana: null, effective_life: 7 }
  })
  expect(pathNumbersIn({ values: { life: 'much' } })).toBeNull()
  expect(pathNumbersIn(JSON.parse(JSON.stringify(made())))).toEqual(made())
})
