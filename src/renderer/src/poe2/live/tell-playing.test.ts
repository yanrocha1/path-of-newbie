import { expect, it } from 'vitest'
import type { Poe2Build } from '../../../../shared/poe2/build'
import { LIVE_OFF, type LiveState } from '../../../../shared/poe2/live'
import { keptBuild } from '../build/kept-build.test-support'
import { gameForBuild } from './tell-playing'

const character = { level: 42, taken: [1, 2], source: 'game-log', at: null } as const
const state = (more: Partial<LiveState>): LiveState => ({
  ...LIVE_OFF,
  on: true,
  className: 'mercenary',
  character,
  ...more
})
const build = {
  character: { className: 'Mercenary', ascendancy: 'Gemling Legionnaire' }
} as Poe2Build
const question = { id: 'q', isSwitch: true, options: [] }

it('tells the panel the very points the Tree tab shows, even those that may be wrong', () => {
  for (const more of [{}, { missing: 'beginning' }, { missing: 'middle' }, { question }] as const) {
    expect(gameForBuild(state(more), build)).toBe(character)
  }
})

it('tells of a character of another class too, and that this build has no way for it', () => {
  expect(gameForBuild(state({ className: 'witch' }), build)).toEqual({
    ...character,
    elsewhere: true
  })
  expect(gameForBuild(state({ className: 'duelist' }), build)).toBe(character)
  expect(gameForBuild(state({}), null)).toBeNull()
})

it('tells one of two builds of the same class only of its own character', () => {
  const [one, other] = [keptBuild('one', { characters: ['ana'] }), keptBuild('other')]
  const ana = { id: 'ana', className: 'lich', level: 42, points: 2 } as const
  const now = state({ className: 'lich', characters: [ana] })
  const at = (importedAt: string): Poe2Build =>
    ({
      source: { importedAt },
      character: { className: 'Witch', ascendancy: 'Lich' }
    }) as Poe2Build
  expect(gameForBuild(now, at('one'), [one, other])).toBe(character)
  expect(gameForBuild(now, at('other'), [one, other])).toBeNull()
  // Until the person says which one it is, either may be.
  const free = [keptBuild('one'), other]
  expect(gameForBuild(now, at('other'), free)).toBe(character)
})

it('shows no points of the last one played for a build of another class, while only supposed', () => {
  expect(gameForBuild(state({ className: 'witch', isSupposed: true }), build)).toBeNull()
})
