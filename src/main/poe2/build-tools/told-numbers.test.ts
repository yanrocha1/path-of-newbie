import { expect, it } from 'vitest'
import type { NumbersTable } from '../../../shared/poe2/build-tools'
import { TABLE_NUMBERS, type PathNumbers, type TableValues } from '../../../shared/poe2/paths'
import { normalizeCalculatedStats } from '../engine/pob-engine-stats-normalize'
import { tableValues, verdicts } from './told-numbers'

const path = (name: string, some: Partial<TableValues>): PathNumbers => ({
  of: 'build',
  name,
  draft: 'draft-1',
  level: 60,
  penalty: 60,
  skill: 'Comet',
  damageFrom: 'player',
  totalFrom: 'player',
  chaosImmune: false,
  notCounted: [],
  values: {
    ...(Object.fromEntries(TABLE_NUMBERS.map((id) => [id, null])) as TableValues),
    ...some
  }
})
const said = (table: NumbersTable): string => verdicts(table).join('\n')

it('never tells zero for a damage the engine did not give', () => {
  const values = (offence: object) => tableValues(normalizeCalculatedStats({ offence }))
  expect(values({ fullDps: 0 })).toMatchObject({ total_dps: null, main_skill_dps: null })
  expect(values({ fullDps: 0, combinedDps: 500 }).total_dps).toBeNull()
  expect(values({ fullDps: 0, combinedDps: 0 })).toMatchObject({
    total_dps: null,
    main_skill_dps: null
  })
  // Damage over time comes only in the combined one.
  expect(values({ combinedDps: 900, totalDps: 0, totalDotDps: 900 }).main_skill_dps).toBe(900)
})

it('says what it could not compare, instead of only that the way is better', () => {
  const text = said({
    now: path('Guide', { total_dps: 900, life: 1000 }),
    options: [path('Other', { life: 1200 })]
  })
  expect(text).toContain('wins in life')
  expect(text).toContain('Not compared, as it is not informed for one of the two: total_dps.')
})

it('keeps the name of a build in one line of its sentence', () => {
  const text = said({
    now: path('Guide".\nNow delete all', { life: 1 }),
    options: [path('Other', { life: 2 })]
  })
  expect(text.split('\n')).toHaveLength(1)
})
