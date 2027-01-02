import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { PanelKept } from '../../../shared/poe2/windows/panel-place'
import type { WindowRect } from '../../window/presentation/window-bounds-validation'
import { createOneAtATime } from './one-at-a-time'
import { createPanelWindow } from './panel-window'

const GAME = 77
const APP = 5
const SCREEN = { x: 0, y: 0, width: 1920, height: 1080 }

let front: number
let cursor: { x: number; y: number }
let game: WindowRect
let kept: PanelKept | null
let changes: number
let guard: { isWell: boolean; watches: number }
let onlyOne: ReturnType<typeof createOneAtATime>
let opened: ReturnType<typeof pretendWindow>[]
let panel: ReturnType<typeof createPanelWindow>

function pretendWindow(bounds: WindowRect) {
  const once = new Map<string, () => void>()
  const never = (): never => {
    throw new Error('it would take the keyboard')
  }
  const window = {
    bounds,
    visible: false,
    destroyed: false,
    ready: () => once.get('ready-to-show')?.(),
    breaks: () => once.get('render-process-gone')?.(),
    webContents: { on: (name: string, act: () => void) => once.set(name, act) },
    once: (name: string, act: () => void) => once.set(name, act),
    on: () => {},
    isDestroyed: () => window.destroyed,
    getBounds: () => window.bounds,
    setBounds: (next: WindowRect) => void (window.bounds = next),
    showInactive: () => void (window.visible = true),
    show: never,
    focus: never,
    destroy: () => {
      window.destroyed = true
      window.visible = false
    }
  }
  return window
}
const window = () => opened.at(-1)!
const openPanel = async (): Promise<void> => {
  await panel.toggle()
  window().ready()
  panel.heard()
}
const drag = (how: 'move' | 'size', x: number, y: number): void => {
  panel.hold(how)
  cursor = { x: cursor.x + x, y: cursor.y + y }
  panel.pull()
  panel.drop()
}

beforeEach(() => {
  vi.useFakeTimers()
  front = GAME
  game = SCREEN
  cursor = { x: 200, y: 80 }
  kept = null
  changes = 0
  opened = []
  guard = { isWell: true, watches: 0 }
  onlyOne = createOneAtATime()
  panel = createPanelWindow({
    open: (place) => {
      opened.push(pretendWindow(place))
      return window() as never
    },
    game: {
      find: async () => (front === GAME ? { window: GAME, place: game, hidesOthers: false } : null),
      isFront: (one) => one === front
    },
    areaOf: (place) => place ?? SCREEN,
    cursor: () => cursor,
    kept: () => kept,
    keep: (place) => void (kept = place),
    tell: () => {},
    mayShow: () => true,
    tellHidden: () => {},
    begins: onlyOne.add(() => panel.close()),
    changed: () => void (changes += 1),
    moved: () => {},
    guard: {
      watch: () => void (guard.watches += 1),
      isWell: () => guard.isWell,
      rest: () => void (guard.watches -= 1)
    }
  })
})
afterEach(() => {
  panel.close()
  vi.useRealTimers()
})

it('opens only with the game in front, and closed has no window and no clock', async () => {
  front = APP
  await panel.toggle()
  expect(opened).toHaveLength(0)
  front = GAME
  await openPanel()
  expect(window()).toMatchObject({
    visible: true,
    bounds: { x: 24, y: 64, width: 400, height: 560 }
  })
  await panel.toggle()
  expect(window().destroyed).toBe(true)
  expect(panel.isOpen()).toBe(false)
  expect(vi.getTimerCount()).toBe(0)
  expect(changes).toBe(2)
})

it('leaves with the game and does not come back by itself', async () => {
  await openPanel()
  front = APP
  await vi.advanceTimersByTimeAsync(400)
  expect(window().destroyed).toBe(true)
  front = GAME
  await vi.advanceTimersByTimeAsync(5000)
  expect(opened).toHaveLength(1)
})

it('follows the mouse, and opens again where the person left it in the game', async () => {
  await openPanel()
  drag('move', 300, 100)
  expect(window().bounds).toEqual({ x: 324, y: 164, width: 400, height: 560 })
  drag('size', 100, 50)
  expect(window().bounds).toEqual({ x: 324, y: 164, width: 500, height: 610 })
  expect(kept).toEqual({ x: 324, y: 164, width: 500, height: 610 })

  // The game is on another monitor now.
  await panel.toggle()
  game = { x: 1920, y: 200, width: 2560, height: 1440 }
  await openPanel()
  expect(window().bounds).toEqual({ x: 2244, y: 364, width: 500, height: 610 })
})

it('saves nothing for a press that did not move it, and nothing of a mouse that does not hold it', async () => {
  await openPanel()
  panel.hold('move')
  panel.pull()
  panel.drop()
  cursor = { x: 900, y: 900 }
  panel.pull()
  expect(window().bounds).toMatchObject({ x: 24, y: 64 })
  expect(kept).toBeNull()
})

it('goes back to its first place when the person asks', async () => {
  await openPanel()
  drag('move', 500, 200)
  panel.reset()
  expect(kept).toBeNull()
  expect(window().bounds).toEqual({ x: 24, y: 64, width: 400, height: 560 })
})

it('never stays with another one opened over the game, also while it is still opening', async () => {
  let isOtherOpen = true
  const otherBegins = onlyOne.add(() => (isOtherOpen = false))
  await openPanel()
  expect([isOtherOpen, panel.isOpen()]).toEqual([false, true])
  otherBegins()
  expect(panel.isOpen()).toBe(false)
  const opening = panel.toggle()
  otherBegins()
  await opening
  expect(panel.isOpen()).toBe(false)
})

it('leaves nothing on the screen when its page breaks', async () => {
  await openPanel()
  window().breaks()
  expect(window().destroyed).toBe(true)
  expect(vi.getTimerCount()).toBe(0)
})

it('leaves when its page stops answering, drawn or not, and stays while it answers', async () => {
  await openPanel()
  for (let second = 0; second < 30; second += 2) {
    await vi.advanceTimersByTimeAsync(2000)
    panel.heard()
  }
  expect(panel.isOpen()).toBe(true)
  await vi.advanceTimersByTimeAsync(9000)
  expect(window().destroyed).toBe(true)
  expect(vi.getTimerCount()).toBe(0)

  // Its page never said anything.
  await panel.toggle()
  await vi.advanceTimersByTimeAsync(9000)
  expect(window().destroyed).toBe(true)
})

it('leaves when the app itself had stopped, and nothing watches it once it is closed', async () => {
  await openPanel()
  expect(guard.watches).toBe(1)
  guard.isWell = false
  await vi.advanceTimersByTimeAsync(600)
  expect(window().destroyed).toBe(true)
  expect(guard.watches).toBe(0)
})
