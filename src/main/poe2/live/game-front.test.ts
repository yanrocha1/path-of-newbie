import { beforeEach, expect, it, vi } from 'vitest'
import { createGameFront } from './game-front'
import { isGameName } from './game-open'

const GAME = 40
const BROWSER = 7
let front = 0
const BOTH = [
  { pid: GAME, name: 'PathOfExileSteam.exe' },
  { pid: BROWSER, name: 'browser.exe' }
]
let open = BOTH
const programs = vi.fn(async () => open)
const entered = vi.fn()
const settles = (): Promise<unknown> => vi.advanceTimersByTimeAsync(0)
let isGameInFront: () => boolean
let isGameOpen: () => boolean
let find: () => Promise<boolean>
let onEntered: ReturnType<typeof createGameFront>['onEntered']
let onChanged: ReturnType<typeof createGameFront>['onChanged']

beforeEach(() => {
  vi.useFakeTimers()
  vi.clearAllMocks()
  front = 0
  open = BOTH
  const game = createGameFront({ inFront: () => front, programs, isGame: isGameName })
  isGameInFront = game.isNow
  isGameOpen = game.isOpen
  find = game.find
  onEntered = game.onEntered
  onChanged = game.onChanged
  onEntered(entered)
})

/** Looks once, and again once the list of programs was read. */
async function comes(program: number): Promise<boolean> {
  front = program
  isGameInFront()
  await settles()
  return isGameInFront()
}

it('knows the game by its name, and tells of it each time it comes to the front', async () => {
  expect(await comes(BROWSER)).toBe(false)
  expect(entered).not.toHaveBeenCalled()
  expect(await comes(GAME)).toBe(true)
  expect(await comes(GAME)).toBe(true)
  expect(entered.mock.calls).toEqual([[GAME]])
  await comes(BROWSER)
  expect(await comes(GAME)).toBe(true)
  expect(entered).toHaveBeenCalledTimes(2)
})

it('tells everybody who follows when the game comes and when it leaves', async () => {
  const [one, other] = [vi.fn(), vi.fn()]
  const stop = onChanged(one)
  onChanged(other)
  await comes(BROWSER)
  await comes(GAME)
  await comes(GAME)
  await comes(BROWSER)
  expect(one.mock.calls).toEqual([[true], [false]])
  stop()
  await comes(GAME)
  expect(one).toHaveBeenCalledTimes(2)
  expect(other.mock.calls).toEqual([[true], [false], [true]])
  expect(entered).toHaveBeenCalledTimes(2)
})

it('knows the game is open behind another window, and no longer once a list comes without it', async () => {
  expect(isGameOpen()).toBe(false)
  await comes(GAME)
  await comes(BROWSER)
  expect(isGameOpen()).toBe(true)
  open = [BOTH[1]!, { pid: 99, name: 'notes.exe' }]
  await comes(99)
  expect(isGameOpen()).toBe(false)
})

it('reads the list of programs only for one it does not know', async () => {
  await comes(BROWSER)
  for (let at = 0; at < 20; at += 1) {
    await comes(GAME)
    await comes(BROWSER)
  }
  expect(programs).toHaveBeenCalledTimes(1)
  await comes(99)
  expect(programs).toHaveBeenCalledTimes(2)
})

it('does not take another program for the game when it gets the number the game had', async () => {
  await comes(GAME)
  await comes(BROWSER)
  open = [{ pid: GAME, name: 'notes.exe' }, open[1]!]
  await vi.advanceTimersByTimeAsync(61_000)
  expect(await comes(GAME)).toBe(false)
})

it('says no when the list cannot be read, and asks again at the next change', async () => {
  open = [{ pid: GAME, name: 'PathOfExile.exe' }]
  programs.mockRejectedValueOnce(new Error('refused'))
  expect(await comes(GAME)).toBe(false)
  expect(await comes(0)).toBe(false)
  expect(await comes(GAME)).toBe(true)
})

it('finds the game that stays in front once the list can be read, asking once a second at most', async () => {
  programs.mockRejectedValueOnce(new Error('refused')).mockRejectedValueOnce(new Error('refused'))
  for (let at = 0; at < 15; at += 1) {
    await comes(GAME)
    await vi.advanceTimersByTimeAsync(100)
  }
  expect(programs).toHaveBeenCalledTimes(2)
  await vi.advanceTimersByTimeAsync(1000)
  expect(await comes(GAME)).toBe(true)
  expect(entered).toHaveBeenCalledTimes(1)
})

it('finds the game when it came to the front while the list was being read', async () => {
  front = BROWSER
  isGameInFront()
  front = GAME
  isGameInFront()
  await settles()
  expect(isGameInFront()).toBe(true)
  expect(entered).toHaveBeenCalledTimes(1)
})

it('finds a game opened while the list was being read', async () => {
  open = [BOTH[1]!]
  front = BROWSER
  isGameInFront()
  front = GAME
  isGameInFront()
  open = BOTH
  await settles()
  expect(isGameInFront()).toBe(true)
  expect(programs).toHaveBeenCalledTimes(2)
})

it('waits for the list for who asks once, even when another window came meanwhile', async () => {
  front = GAME
  const first = find()
  await settles()
  expect(await first).toBe(true)
  open = [BOTH[1]!]
  await vi.advanceTimersByTimeAsync(61_000)
  front = BROWSER
  const second = find()
  front = GAME
  open = BOTH
  await settles()
  expect(await second).toBe(true)
  programs.mockRejectedValueOnce(new Error('refused'))
  front = 99
  expect(await find()).toBe(false)
})

it('tells who begins to follow of a game that is already in front', async () => {
  await comes(GAME)
  const later = vi.fn()
  onEntered(later)
  isGameInFront()
  expect(later.mock.calls).toEqual([[GAME]])
})
