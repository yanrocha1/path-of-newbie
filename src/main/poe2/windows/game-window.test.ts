import { beforeEach, expect, it, vi } from 'vitest'
import { createGameFront } from '../live/game-front'
import { isGameName } from '../live/game-open'
import { createGameWindow } from './game-window'
import { askWindowsInFront } from './windows-in-front'

const windowsSays = vi.hoisted(() => ({ result: 0, state: 2, isMissing: false }))
vi.mock('node:module', () => ({
  createRequire: () => () => ({
    load: (library: string) => {
      if (library === 'shell32.dll' && windowsSays.isMissing) {
        throw new Error('no such library')
      }
      return {
        func: () => (state: Int32Array) => {
          state[0] = windowsSays.state
          return windowsSays.result
        }
      }
    }
  })
}))
vi.mock('../../windows/windows-process-table', () => ({
  readWindowsProcessIdentityTable: async () => [],
  readWindowsProcessIdentityTableFresh: async () => []
}))

const PLACE = { x: 0, y: 0, width: 2560, height: 1440 }
const OPEN = [
  { pid: 10, name: 'PathOfExileSteam.exe' },
  { pid: 20, name: 'Path of Newbie.exe' }
]
let front: number
let isScreenTaken: boolean
let programOf: Record<number, number>
const programs = vi.fn(async () => OPEN)
const game = () =>
  createGameWindow(
    () => ({
      front: () => front,
      programOf: (window) => programOf[window] ?? 0,
      placeOf: () => PLACE,
      isScreenTaken: () => isScreenTaken
    }),
    createGameFront({ inFront: () => programOf[front] ?? 0, programs, isGame: isGameName })
  )

beforeEach(() => {
  programs.mockReset().mockResolvedValue(OPEN)
  front = 1
  isScreenTaken = false
  programOf = { 1: 10, 2: 20 }
})

it('knows the game by its program, and reads the list once for each window of it', async () => {
  const one = game()
  expect(await one.find()).toEqual({ window: 1, place: PLACE, hidesOthers: false })
  expect(await one.find()).toEqual({ window: 1, place: PLACE, hidesOthers: false })
  expect(programs).toHaveBeenCalledOnce()
  // Closed, and Windows gave its number to another program.
  programOf = { 1: 20 }
  expect(await one.find()).toBeNull()
})

it('is not the game when another window is in front, comes in front, or nothing is known', async () => {
  front = 2
  expect(await game().find()).toBeNull()
  front = 0
  expect(await game().find()).toBeNull()
  front = 1
  programs.mockImplementation(async () => {
    front = 2
    return OPEN
  })
  expect(await game().find()).toBeNull()
  front = 1
  programs.mockRejectedValue(new Error('no list'))
  expect(await game().find()).toBeNull()
  expect(await createGameWindow(() => null).find()).toBeNull()
})

it('tells when the game hides what shows over it', async () => {
  isScreenTaken = true
  expect(await game().find()).toMatchObject({ hidesOthers: true })
  // Another program that takes the screen is not the game.
  front = 2
  expect(await game().find()).toBeNull()
})

it('takes from Windows only the clear answer that a program draws straight to the screen', () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const platform = vi.spyOn(process, 'platform', 'get').mockReturnValue('win32')
  const taken = (now: Partial<typeof windowsSays>): boolean | undefined => {
    Object.assign(windowsSays, { result: 0, state: 2, isMissing: false }, now)
    return askWindowsInFront()?.isScreenTaken()
  }
  expect(taken({ state: 3 })).toBe(true)
  // A game in a window that fills the screen, a presentation, nothing special.
  expect([2, 4, 5, 7].map((state) => taken({ state }))).toEqual([false, false, false, false])
  expect(taken({ state: 3, result: -1 })).toBe(false)
  // Without that library the card goes on working.
  expect(taken({ state: 3, isMissing: true })).toBe(false)
  platform.mockRestore()
})
