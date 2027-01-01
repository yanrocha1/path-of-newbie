import { EventEmitter } from 'node:events'
import type { BrowserWindow } from 'electron'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { SearchForm } from '../../../shared/poe2/windows/whole'
import type { FoundGame } from './game-window'
import { showOverGame, type OwnActive } from './show-over-game'
import { createWholeWindow } from './whole-window'

const GAME: FoundGame = {
  window: 7,
  place: { x: 0, y: 0, width: 1920, height: 1080 },
  hidesOthers: false
}
const APP = 1
const SEARCH = 2
/** As Windows did in clique-na-busca.yml: `above` is from the top down. */
const pretendWindows = (active: number, above: number[]) => {
  const now = { active, above, front: GAME.window }
  const raise = (window: number): void => {
    now.above = [window, ...now.above.filter((one) => one !== window)]
  }
  return {
    now,
    asked: {
      active: () => now.active,
      front: () => now.front,
      letGo: () => void (now.active = 0)
    } satisfies OwnActive,
    /** The app gets to the front with its active window, and only then goes to the one pressed. */
    press(window: number): void {
      if (now.active !== 0) {
        raise(now.active)
      }
      raise(window)
      now.active = now.front = window
    }
  }
}
let windows: OwnActive | null
let front: 'game' | 'own' | 'other'
let game: FoundGame | null
let escape: (() => void) | null
let shown: string[]
let form: SearchForm
let aside: number
const giveBack = vi.fn()
const tell = vi.fn()

function pretendWindow() {
  let isGone = false
  const events = new EventEmitter()
  return Object.assign(events, {
    webContents: new EventEmitter(),
    isDestroyed: () => isGone,
    isFocused: () => front === 'own',
    showInactive: () => shown.push('inactive'),
    show: () => shown.push('active'),
    focus: () => shown.push('active'),
    destroy(): void {
      isGone = true
      events.emit('closed')
    }
  })
}
let page: ReturnType<typeof pretendWindow>
const open = () =>
  createWholeWindow({
    begins: () => {},
    open: () => (page = pretendWindow()) as unknown as BrowserWindow,
    game: {
      find: async () => (front === 'game' ? game : null),
      isFront: () => front === 'game'
    },
    cursor: () => ({ x: 1600, y: 700 }),
    areaOf: () => game?.place ?? GAME.place!,
    form: () => form,
    aside: () => aside,
    keepAside: (kept) => (aside = kept),
    followKeyboard: () => ({ look: () => {}, giveBack }),
    holdEscape: (press) => {
      escape = press
      return () => (escape = null)
    },
    tellHidden: () => {},
    tell,
    mayShow: () => true,
    show: (window) => showOverGame(window, windows),
    changed: () => {}
  })

beforeEach(() => {
  vi.useFakeTimers()
  vi.clearAllMocks()
  front = 'game'
  game = GAME
  escape = null
  form = 'whole'
  aside = 0
  shown = []
  windows = null
})
afterEach(() => {
  expect(vi.getTimerCount()).toBe(0)
  vi.useRealTimers()
})

it('opens only with the game in front, and never when the game would hide it', async () => {
  const whole = open()
  front = 'other'
  expect(await whole.open()).toBe(false)
  front = 'game'
  game = { ...GAME, hidesOthers: true }
  expect(await whole.open()).toBe(false)
  expect(whole.isOpen()).toBe(false)
  expect(escape).toBeNull()
})

it.each(['whole', 'column'] as const)(
  'has Esc only while it is open, and gives the keyboard back to the game: %s',
  async (chosen) => {
    form = chosen
    const whole = open()
    await whole.open()
    page.emit('ready-to-show')
    expect(shown).toEqual(['inactive'])
    expect(tell).toHaveBeenCalledTimes(1)
    front = 'own'
    escape!()
    expect(whole.isOpen()).toBe(false)
    expect(page.isDestroyed()).toBe(true)
    expect(giveBack).toHaveBeenCalledTimes(1)
    expect(escape).toBeNull()
  }
)

it.each([
  ['never had the focus', APP],
  ['had it and lost it', 0]
])('never brings the app over the game on the first press in it, when it %s', async (_, active) => {
  const pretend = pretendWindows(active, [SEARCH, GAME.window, APP])
  windows = pretend.asked
  const whole = open()
  await whole.open()
  page.emit('ready-to-show')
  expect(shown).toEqual(['inactive'])
  pretend.press(SEARCH)
  expect(pretend.now.above).toEqual([SEARCH, GAME.window, APP])
  whole.close()
})

it('stays while the person is in it, and leaves the keyboard to another program they went to', async () => {
  const whole = open()
  await whole.open()
  page.emit('ready-to-show')
  front = 'own'
  await vi.advanceTimersByTimeAsync(5000)
  expect(whole.isOpen()).toBe(true)
  front = 'other'
  await vi.advanceTimersByTimeAsync(1000)
  expect(whole.isOpen()).toBe(false)
  expect(giveBack).not.toHaveBeenCalled()
  expect(escape).toBeNull()
})

it.each(['render-process-gone', 'unresponsive'])(
  'never stays over the game when its page is lost: %s',
  async (event) => {
    const whole = open()
    await whole.open()
    page.webContents.emit(event)
    expect(whole.isOpen()).toBe(false)
    expect(escape).toBeNull()
  }
)

it('keeps where the person pushed the column, on a second monitor and for the next time', async () => {
  form = 'column'
  game = { ...GAME, place: { x: -2560, y: 200, width: 2560, height: 1440 } }
  const whole = open()
  await whole.open()
  page.emit('ready-to-show')
  const first = whole.at()!
  expect(first).toMatchObject({ y: 0, height: 1440 })
  whole.push(300)
  expect(whole.at()!.x).toBe(300)
  expect(tell).toHaveBeenCalledTimes(2)
  whole.close()
  await whole.open()
  expect(whole.at()!.x).toBe(300)
  whole.push(-900)
  expect(whole.at()!.x).toBe(0)
  whole.push(first.x + 9)
  expect(whole.at()!.x).toBe(first.x)
  expect(aside).toBe(0)
  whole.close()
})

it('stays the one it opened as, whatever is chosen meanwhile', async () => {
  const whole = open()
  await whole.open()
  form = 'column'
  const { x } = whole.at()!
  whole.push(x + 200)
  expect(whole.form()).toBe('whole')
  expect(whole.at()!.x).toBe(x)
  whole.close()
})
