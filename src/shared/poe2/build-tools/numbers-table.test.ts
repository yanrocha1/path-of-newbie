import { expect, it } from 'vitest'
import { numbersIn, numbersText, saysSomething, shownNumbersIn, type NumbersTable } from '.'
import type { PathNumbers, TableValues } from '../paths'

const values = (some: Partial<TableValues> = {}): TableValues => ({
  total_dps: 9983,
  main_skill_dps: 2117,
  explosion_dps: null,
  life: 1015,
  energy_shield: 1911,
  effective_life: 5049,
  mana: 667,
  spirit_left: 0,
  max_physical_hit: 2941,
  max_fire_hit: 9144,
  max_cold_hit: 7315,
  max_lightning_hit: 7315,
  max_chaos_hit: 1971,
  fire_resistance: 68,
  cold_resistance: 60,
  lightning_resistance: 60,
  chaos_resistance: -20,
  strength: 32,
  dexterity: 35,
  intelligence: 159,
  ...some
})
const path = (some: Partial<PathNumbers> = {}): PathNumbers => ({
  of: 'build',
  name: 'Guide',
  draft: '',
  level: 60,
  penalty: 40,
  skill: 'Essence Drain',
  damageFrom: 'player',
  totalFrom: 'player',
  chaosImmune: false,
  notCounted: [],
  values: values(),
  ...some
})

it('gives the conversation the same table the AI reads, also inside JSON', () => {
  const table: NumbersTable = {
    now: path(),
    options: [
      path({
        name: 'New | path',
        draft: 'draft-2',
        penalty: null,
        chaosImmune: true,
        // As the app gives them: nothing is missing to whoever takes no chaos damage.
        values: values({ chaos_resistance: null, max_chaos_hit: null }),
        notCounted: ['Ring 1', 'Odd Gem']
      })
    ]
  }
  const read = { ...table, options: [{ ...table.options[0]!, name: 'New path' }] }
  expect(numbersIn(`words\n${numbersText(table)}\nwords`)).toEqual(read)
  expect(numbersIn(JSON.stringify({ text: numbersText(table) }))).toEqual(read)
  expect(numbersIn('nothing')).toBeNull()
})

it('draws a table only when the tool said so, and those of an older conversation as ever', () => {
  const table: NumbersTable = { now: path(), options: [path({ values: values({ life: 1100 }) })] }
  const hidden = numbersText(table, false)
  expect(numbersIn(hidden)).toEqual(table)
  expect(shownNumbersIn(hidden)).toBeNull()
  expect(shownNumbersIn(JSON.stringify(hidden))).toBeNull()
  expect(shownNumbersIn(numbersText(table))).toEqual(table)
  const old = numbersText(table).replace(/^the player sees.*\n/m, '')
  expect(old).not.toContain('the player sees')
  expect(shownNumbersIn(old)).toEqual(table)
})

it('has nothing to compare when no number known on both sides changes', () => {
  const says = (some: Partial<TableValues>) =>
    saysSomething({ now: path(), options: [path({ values: values(some) })] })
  expect(says({})).toBe(false)
  expect(says({ main_skill_dps: null })).toBe(false)
  expect(says({ life: 1100 })).toBe(true)
})

it('gives the AI the attack and the explosion apart, and a lost explosion as a loss', () => {
  const now = path({
    skill: 'Whirling Assault',
    values: values({ total_dps: null, main_skill_dps: 180, explosion_dps: 179 })
  })
  const then = (main_skill_dps: number, explosion_dps: number | null): PathNumbers =>
    path({ ...now, values: { ...now.values, main_skill_dps, explosion_dps } })
  const text = numbersText({ now, options: [then(129, 190), then(200, null)] })
  expect(text).toContain('main_skill_dps: 180 | 129 (-51) | 200 (+20)')
  expect(text).toContain('explosion_dps: 179 | 190 (+11) | 0 (-179)')
  expect(text).toContain('never added to the other damage')
  // A build without one hears nothing of it.
  expect(numbersText({ now: path(), options: [path()] })).not.toContain('explosion')
})
