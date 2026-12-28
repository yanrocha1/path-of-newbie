// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { ToGameLook, ToGameRequest, ToGameSaved } from '../../../../shared/poe2/to-game'
import { useBuild } from '../build/current-build'
import { PRETEND_BUILD } from '../playing/pretend-build.fixture-data'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { LOOK } from './pretend-to-game.fixture-data'
import { useToGame } from './to-game-store'
import { watchToGame } from './watch-to-game'

vi.mock('../game-tip/game-texts', async (original) => ({
  ...(await original<object>()),
  loadGameRecords: async () => {},
  loadGameWords: async () => {}
}))
vi.mock('../tree/use-tree-data', () => ({ treeOf: async () => null }))

let onDisk: { of: string; follows: boolean; isTouched: boolean } | null
let build: string
let written: string[]
let stop: () => void

const look = async (): Promise<ToGameLook> => ({
  ...LOOK,
  id: build,
  points: [],
  skills: [],
  items: [],
  written: onDisk && {
    fileName: 'a.build',
    isOld: onDisk.of !== build,
    follows: onDisk.follows,
    isTouched: onDisk.isTouched
  }
})
const save = async ({ id, to }: ToGameRequest): Promise<ToGameSaved> => {
  written.push(`${to} ${id}`)
  onDisk = { ...onDisk!, of: id }
  return { status: 'saved', fileName: 'a.build', isInGame: true }
}
function change(to: string): void {
  build = to
  useBuild.setState({ build: { ...PRETEND_BUILD } })
}

beforeEach(() => {
  vi.useFakeTimers()
  Reflect.set(window, 'api', { poe2ToGame: { look, save } })
  written = []
  onDisk = { of: 'one', follows: true, isTouched: false }
  usePoe2Preferences.setState({ character: 'build' })
  change('one')
  stop = watchToGame()
})
afterEach(() => {
  stop()
  useToGame.setState({ look: null })
  vi.useRealTimers()
})

it('writes once after several changes in a row, and again only when it changes again', async () => {
  await vi.advanceTimersByTimeAsync(10_000)
  expect(written).toEqual([])
  for (const step of ['two', 'three', 'four']) {
    change(step)
    await vi.advanceTimersByTimeAsync(1_000)
  }
  expect(written).toEqual([])
  await vi.advanceTimersByTimeAsync(60_000)
  expect(written).toEqual(['follow four'])
  change('five')
  await vi.advanceTimersByTimeAsync(60_000)
  expect(written).toEqual(['follow four', 'follow five'])
})

it.each([
  ['nobody took it to the game', null],
  ['the person did not let it go along', { of: 'one', follows: false, isTouched: false }],
  ['somebody changed the file', { of: 'one', follows: true, isTouched: true }]
])('writes nothing when %s', async (_why, file) => {
  onDisk = file
  change('two')
  await vi.advanceTimersByTimeAsync(60_000)
  expect(written).toEqual([])
})
