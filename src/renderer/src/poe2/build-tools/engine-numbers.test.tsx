// @vitest-environment happy-dom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { NumbersTable } from '../../../../shared/poe2/build-tools'
import { TABLE_NUMBERS, type PathNumbers, type TableValues } from '../../../../shared/poe2/paths'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { EngineNumbers } from './EngineNumbers'

const NOTHING = Object.fromEntries(TABLE_NUMBERS.map((id) => [id, null])) as TableValues
function path(some: Partial<PathNumbers>, values: Partial<TableValues>): PathNumbers {
  return {
    of: 'build',
    name: 'The guide',
    draft: '',
    level: 60,
    penalty: 40,
    skill: 'Contagion',
    damageFrom: 'player',
    totalFrom: 'player',
    chaosImmune: false,
    notCounted: [],
    values: { ...NOTHING, ...values },
    ...some
  }
}

let root: Root
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  usePoe2Preferences.setState({ language: 'en' })
  document.body.innerHTML = '<div></div>'
  root = createRoot(document.body.firstElementChild!)
})
afterEach(async () => {
  await act(async () => root.unmount())
  vi.unstubAllGlobals()
})

const draw = (tables: readonly NumbersTable[]): Promise<void> =>
  act(async () => root.render(<EngineNumbers tables={tables} />))
const rows = (within: ParentNode): readonly string[] =>
  [...within.querySelectorAll('tbody tr')].map((row) =>
    [...row.children].map((cell) => cell.textContent).join(' ')
  )
const firstTable = (): Element => document.querySelector('.engine-numbers > .table-scroll')!

it('shows what changed with before, now and the difference, and the rest one click away', async () => {
  const now = path({}, { total_dps: 9983, life: 1015, fire_resistance: 68, spirit_left: 3 })
  const then = path(
    { name: 'New ring', draft: 'draft-1' },
    { total_dps: 11_380, life: 1015, fire_resistance: 60, spirit_left: 9 }
  )
  await draw([{ now, options: [then] }])
  expect(rows(firstTable())).toEqual([
    'Total damage 9,983 11,380 +1,397',
    'Fire resistance 68% 60% −8%'
  ])
  const more = document.querySelector('.engine-numbers > details')!
  expect(rows(more)).toContain('Free Spirit 3 9 +6')
  expect(
    rows(more)
      .find((row) => row.startsWith('Mana'))
      ?.toLowerCase()
  ).toBe('mana not reported not reported ')
  const said = document.querySelector('.engine-numbers > p')!.textContent
  expect(said).toBe(
    'These are the numbers of the build The guide, not yours. Calculated at level 60. Resistance penalty used: 40%.'
  )
})

it('says where an option was calculated otherwise, and what no number counts', async () => {
  const now = path({ totalFrom: 'minion' }, { total_dps: 100 })
  await draw([
    {
      now,
      options: [
        path(
          { name: 'Other way', draft: 'draft-1', level: 70, penalty: 60, skill: 'Comet' },
          { total_dps: 90 }
        ),
        path({ name: '', draft: 'draft-2', notCounted: ['Ring 1'] }, { total_dps: 120 })
      ]
    }
  ])
  expect([...firstTable().querySelectorAll('thead th')].map((one) => one.textContent)).toEqual([
    'Number',
    'Before',
    'Other way',
    'Option 2'
  ])
  const said = document.querySelector('.engine-numbers')!.textContent
  expect(said).toContain('In Other way, at level 70.')
  expect(said).toContain('In Other way, the penalty is 60%.')
  expect(said).toContain('In Other way, the main skill is Comet.')
  expect(said).toContain('no number counts them: Ring 1.')
})

it('names the damage of the minions as theirs', async () => {
  const minion = { totalFrom: 'minion', damageFrom: 'minion' } as const
  await draw([
    {
      now: path(minion, { total_dps: 100, main_skill_dps: 10 }),
      options: [path({ ...minion, draft: 'draft-1' }, { total_dps: 150, main_skill_dps: 15 })]
    }
  ])
  expect(document.body.textContent).toContain('Total damage of the minions')
  expect(document.body.textContent).toContain('Damage of Contagion, each minion')
})
