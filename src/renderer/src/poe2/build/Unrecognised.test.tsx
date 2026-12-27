// @vitest-environment happy-dom
import { act, cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { stageKey, useCalculated } from './calculated'
import { useBuild } from './current-build'
import { UnrecognisedLine, UnrecognisedNotice } from './Unrecognised'
import { useToldUnknown } from './unrecognised-parts'

const SELECTION = { itemSetId: '1', skillSetId: '1', treeIndex: 1, weaponSet: 1 } as const
const shield = { id: '7', name: 'Golden Flame', base: 'Shield Never Made', rarity: 'UNIQUE' }
const build = {
  sets: { items: [{ id: '1', slots: { 'Weapon 2': shield }, jewelSockets: {} }] }
}
const found = (pieces: readonly object[], gems: readonly string[], points: readonly number[]) => ({
  unrecognised: { pieces, gems, points }
})
const SHIELD = { place: 'Weapon 2', id: '7' }

function show(stats: object | null, buildKey = 'mine'): void {
  act(() => {
    useBuild.setState({ build, told: { key: buildKey }, selection: SELECTION } as never)
    useCalculated.setState({ of: stageKey(buildKey, SELECTION), stats, working: false } as never)
  })
}
const text = (): string => document.body.textContent ?? ''
const press = (): void => act(() => document.querySelector('button')!.click())

beforeEach(() => {
  localStorage.clear()
  useToldUnknown.setState({ closed: [] })
  usePoe2Preferences.setState({ language: 'pt', character: 'build', build: 'mine' })
})
afterEach(() => {
  cleanup()
  usePoe2Preferences.setState({ character: 'none', build: '' })
  useBuild.setState({ build: null, told: null, selection: null })
  useCalculated.setState({ of: null, stats: null })
})

it('says which ones, and that the numbers leave them out', () => {
  render(
    <>
      <UnrecognisedNotice />
      <UnrecognisedLine />
    </>
  )
  expect(text()).toBe('')
  show(found([SHIELD], ['Gem Never Made'], [999999]))
  // Not twice on one screen: the line waits for the notice.
  expect(text().match(/Golden Flame/g)).toHaveLength(1)
  press()
  expect(text()).toBe(
    'O app não conhece: Golden Flame (Mão secundária); Gem Never Made; 1 ponto da árvore. Os números não contam isso.'
  )
  show({})
  expect(text()).toBe('')
  show(found([], ['A', 'B', 'C', 'D', 'E'], []))
  press()
  expect(text()).toContain('A; B; C e mais 2.')
  show(
    found(
      [
        { ...SHIELD, place: 'Ring 3' },
        { place: 'Jewel 5', id: '9' }
      ],
      [],
      []
    )
  )
  press()
  expect(text()).toContain('Golden Flame (Ring 3); joia da árvore.')
})

it('is not of another stage, nor of the example', () => {
  render(
    <>
      <UnrecognisedNotice />
      <UnrecognisedLine />
    </>
  )
  show(found([SHIELD], [], []))
  act(() => useCalculated.setState({ of: 'another' }))
  expect(text()).toBe('')
  show(found([SHIELD], [], []))
  act(() => usePoe2Preferences.setState({ character: 'example' }))
  expect(text()).toBe('')
})

it('is told once, also in another opening, and again only for something new', async () => {
  const first = render(<UnrecognisedNotice />)
  show(found([SHIELD], [], []))
  expect(text()).toContain('Golden Flame')
  press()
  expect(text()).toBe('')
  // The build was saved again, with the same shield.
  show(found([SHIELD], [], []), 'saved again')
  expect(text()).toBe('')
  first.unmount()

  vi.resetModules()
  const again = await import('./unrecognised-parts')
  expect(again.useToldUnknown.getState().closed).toHaveLength(1)

  render(<UnrecognisedNotice />)
  show(found([SHIELD], ['Gem Never Made'], []))
  expect(text()).toContain('Gem Never Made')
  press()
  expect(text()).toBe('')
})
