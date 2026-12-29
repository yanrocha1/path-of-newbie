// @vitest-environment happy-dom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { ItemSlot } from '../../../../shared/poe2/highlight-targets'
import { stageKey, useCalculated } from '../build/calculated'
import { useBuild } from '../build/current-build'
import { LIVE_OFF } from '../../../../shared/poe2/live'
import { useKeptBuilds } from '../build/kept-builds'
import { useLive } from '../live/live-store'
import { useOwnPieces } from '../live/own-pieces-store'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { madeUpStats } from '../screens/made-up-builds'
import { measureAgain } from './wishes-in-turn'
import { usePieceWishes, useWishesOf } from './use-piece-wishes'

const SELECTION = { itemSetId: '1', weaponSet: 1, skillSetId: '1', treeIndex: 1 } as const
const numbers = () => madeUpStats({ activeSpec: 1, activeItemSet: 1, activeSkillSet: 1 }, 0)

let root: Root
const pieceWishes = vi.fn()
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  pieceWishes.mockReset()
  pieceWishes.mockResolvedValue({
    status: 'calculated',
    values: { status: 'good', wishes: [], own: null }
  })
  Object.assign(window, { api: { poe2Engine: { pieceWishes } } })
  usePoe2Preferences.setState({ character: 'build' })
  const build = {
    source: { kind: 'code' },
    character: { className: 'Mercenary', ascendancy: 'None', level: 14 },
    sets: { items: [], trees: [], skills: [] }
  }
  useBuild.setState({ build, told: { key: 'mine' }, selection: SELECTION } as never)
  root = createRoot(document.body.appendChild(document.createElement('div')))
})
afterEach(() => {
  act(() => root.unmount())
  vi.unstubAllGlobals()
})

const calculated = (stats: object | null): void =>
  useCalculated.setState({
    of: stageKey('mine', SELECTION),
    stats: stats as never,
    working: stats === null
  })
function Probe(props: { slot: ItemSlot; opened: boolean }): React.JSX.Element {
  const read = usePieceWishes(props.slot, props.opened)
  return <p>{typeof read === 'string' ? read : read.status}</p>
}
async function show(slot: ItemSlot, opened: boolean): Promise<string | null> {
  await act(async () => root.render(<Probe slot={slot} opened={opened} />))
  return document.body.lastElementChild!.textContent
}

function Queue(): null {
  useWishesOf(['ring1'])
  return null
}
it('takes what the queue measured, or is measuring, without asking twice', async () => {
  let answer: (reading: object) => void = () => {}
  pieceWishes.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)))
  calculated(numbers())
  await act(async () =>
    root.render(
      <>
        <Queue />
        <Probe slot="ring1" opened />
      </>
    )
  )
  expect(pieceWishes).toHaveBeenCalledTimes(1)
  const own = { head: { name: 'Doom Loop' } }
  await act(async () =>
    answer({ status: 'calculated', values: { status: 'costs', wishes: [], own } })
  )
  expect(document.body.lastElementChild!.textContent).toBe('costs')
  await act(async () => measureAgain())
  await act(async () => root.render(null))
  expect(await show('ring1', true)).toBe('costs')
  expect(pieceWishes).toHaveBeenCalledTimes(1)
})

it('asks only for an opened piece, once for each reading of the build', async () => {
  calculated(null)
  expect(await show('ring1', true)).toBe('calculating')
  await act(async () => calculated(numbers()))
  expect(pieceWishes.mock.calls).toEqual([[{ slot: 'Ring 1', level: 14 }]])
  await show('ring2', false)
  await show('ring1', true)
  expect(pieceWishes).toHaveBeenCalledTimes(1)
  await act(async () => calculated(numbers()))
  expect(pieceWishes).toHaveBeenCalledTimes(2)
})

it('asks again once the person keeps another piece', async () => {
  calculated(numbers())
  await show('ring1', true)
  await act(async () => useOwnPieces.setState(({ change }) => ({ change: change + 1 })))
  expect(pieceWishes).toHaveBeenCalledTimes(2)
})

it('never says what an earlier piece got, and asks again after a failure', async () => {
  calculated(numbers())
  pieceWishes.mockResolvedValueOnce({ status: 'not-calculated', reason: 'timeout' })
  expect(await show('belt', true)).toBe('unknown')
  pieceWishes.mockReturnValueOnce(new Promise(() => {}))
  expect(await show('boots', true)).toBe('calculating')
  expect(await show('belt', true)).toBe('good')
})

it('asks again once the person says which build the character has', async () => {
  const character = { level: 14, taken: [], source: 'game-log', at: '' }
  const shown = { id: 'one', name: '', className: 'mercenary', level: 14, points: 0 }
  const kept = (id: string, characters: readonly string[]) => ({
    id,
    className: 'Mercenary',
    ascendancy: null,
    characters,
    refused: [],
    origin: { kind: 'code' },
    owner: { exact: [`|at ${id}`] },
    broughtAt: id
  })
  useLive.setState({ state: { ...LIVE_OFF, on: true, character, characters: [shown] } as never })
  useKeptBuilds.setState({ kept: [kept('a', []), kept('b', [])] as never })
  calculated(numbers())
  await show('ring1', true)
  await act(async () =>
    useKeptBuilds.setState({ kept: [kept('a', ['one']), kept('b', [])] as never })
  )
  expect(pieceWishes).toHaveBeenCalledTimes(2)
  useLive.setState({ state: null })
  useKeptBuilds.setState({ kept: [] })
})
