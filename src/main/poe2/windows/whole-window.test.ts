import { EventEmitter } from 'node:events'
import type { BrowserWindow } from 'electron'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { FoundGame } from './game-window'
import { createWholeWindow } from './whole-window'

const GAME: FoundGame = {
  window: 7,
  place: { x: 0, y: 0, width: 1920, height: 1080 },
  hidesOthers: false
}
let front: 'game' | 'own' | 'other'
let game: FoundGame | null
let escape: (() => void) | null
let shown: string[]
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
    open: () => (page = pretendWindow()) as unknown as BrowserWindow,
    game: {
      find: async () => (front === 'game' ? game : null),
      isFront: () => front === 'game'
    },
    cursor: () => ({ x: 1600, y: 700 }),
    areaOf: () => GAME.place!,
    followKeyboard: () => ({ look: () => {}, giveBack }),
    holdEscape: (press) => {
      escape = press
      return () => (escape = null)
    },
    tellHidden: () => {},
    tell,
    mayShow: () => true,
    changed: () => {}
  })

beforeEach(() => {
  vi.useFakeTimers()
  vi.clearAllMocks()
  front = 'game'
  game = GAME
  escape = null
  shown = []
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

it('has Esc only while it is open, and gives the keyboard back to the game', async () => {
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
