import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { CopiedItemCard } from '../../../shared/poe2/copied-item'
import { OVER_SIZE } from '../../../shared/poe2/windows/over-place'
import type { OverSettings } from '../../../shared/poe2/windows/windows-state'
import type { WindowRect } from '../../window/presentation/window-bounds-validation'
import { createOneAtATime } from './one-at-a-time'
import { createOverGame } from './over-game'

const GAME = 77
const APP = 5
const LEFT = { x: 0, y: 0, width: 1920, height: 1040 }
const RIGHT = { x: 1920, y: 0, width: 1536, height: 824 }

let front: number
let settings: OverSettings
let miniOpen: boolean
let hidesOthers: boolean
/** What was said, at each copy, of the game hiding the answer. */
let hidden: boolean[]
let cursor: { x: number; y: number }
let gamePlace: WindowRect | null
/** What the person saw, in order: an item's name, or null for an empty window. */
let told: (string | null)[]
let panelChanges: number
let onlyOne: ReturnType<typeof createOneAtATime>
let opened: ReturnType<typeof pretendWindow>[]
let over: ReturnType<typeof createOverGame>

function pretendWindow(place: WindowRect) {
  const once = new Map<string, () => void>()
  const window = {
    bounds: place,
    visible: false,
    destroyed: false,
    shows: 0,
    hides: 0,
    ready: () => once.get('ready-to-show')?.(),
    webContents: { on: () => {} },
    once: (name: string, act: () => void) => once.set(name, act),
    on: () => {},
    isVisible: () => window.visible,
    isDestroyed: () => window.destroyed,
    getBounds: () => window.bounds,
    setBounds: (next: WindowRect) => void (window.bounds = next),
    showInactive: () => {
      window.visible = true
      window.shows += 1
    },
    show: () => {
      throw new Error('it would take the keyboard')
    },
    focus: () => {
      throw new Error('it would take the keyboard')
    },
    hide: () => {
      window.visible = false
      window.hides += 1
    },
    destroy: () => {
      window.destroyed = true
      window.visible = false
    }
  }
  return window
}

const card = (id: string, isAnswered = false): CopiedItemCard =>
  ({ id, result: isAnswered ? { answer: 'better' } : null }) as CopiedItemCard
const settle = (): Promise<void> => vi.advanceTimersByTimeAsync(0).then(() => {})
const copy = async (id: string, isAnswered = false): Promise<void> => {
  over.show(card(id, isAnswered))
  await settle()
}
const window = () => opened.at(-1)!

beforeEach(() => {
  vi.useFakeTimers()
  front = GAME
  settings = { on: true, place: 'item' }
  miniOpen = false
  hidesOthers = false
  hidden = []
  cursor = { x: 300, y: 400 }
  gamePlace = LEFT
  told = []
  opened = []
  panelChanges = 0
  onlyOne = createOneAtATime()
  over = createOverGame({
    open: (place) => {
      opened.push(pretendWindow(place))
      return window() as never
    },
    game: {
      find: async () => (front === GAME ? { window: GAME, place: gamePlace, hidesOthers } : null),
      isFront: (one) => one === front
    },
    cursor: () => cursor,
    areaOf: (game) => (game && game.x >= RIGHT.x ? RIGHT : LEFT),
    settings: () => settings,
    isMiniOpen: () => miniOpen,
    tellHidden: (isHidden) => void hidden.push(isHidden),
    tell: () => void told.push(over.card()?.id ?? null),
    panelChanged: () => void (panelChanges += 1),
    panelBegins: onlyOne.add(() => over.panel.hide()),
    mayShow: () => true
  })
})
afterEach(() => {
  over.close()
  vi.useRealTimers()
})

it('shows the item at once, then its answer, and leaves eight seconds after the answer', async () => {
  await copy('one')
  expect(window().visible).toBe(false)
  window().ready()
  expect(window().visible).toBe(true)
  await vi.advanceTimersByTimeAsync(5000)
  over.show(card('one', true))
  await vi.advanceTimersByTimeAsync(7900)
  expect(window().visible).toBe(true)
  await vi.advanceTimersByTimeAsync(200)
  expect(window().visible).toBe(false)
  expect(told).toEqual(['one', 'one', null])

  // Measured again because the build changed: it was not copied again.
  over.show(card('one'))
  over.show(card('one', true))
  await settle()
  expect(window().visible).toBe(false)
})

it('waits for the value without a blink, and leaves eight seconds after it', async () => {
  const valued = (is: 'looking' | 'range', isAnswered = true): CopiedItemCard =>
    ({ ...card('one', isAnswered), worth: { is } }) as CopiedItemCard
  over.show(valued('looking', false))
  await settle()
  window().ready()
  over.show(valued('looking'))
  await vi.advanceTimersByTimeAsync(38_000)
  expect(window()).toMatchObject({ visible: true, shows: 1, hides: 0 })
  over.show(valued('range'))
  await vi.advanceTimersByTimeAsync(7900)
  expect(window()).toMatchObject({ visible: true, shows: 1, hides: 0 })
  await vi.advanceTimersByTimeAsync(200)
  expect(window().visible).toBe(false)

  // One that takes too long, or comes after the person left the game, brings nothing back.
  over.show({ ...valued('looking'), id: 'two' })
  await settle()
  front = APP
  await vi.advanceTimersByTimeAsync(500)
  front = GAME
  over.show({ ...valued('range'), id: 'two' })
  await settle()
  expect(window().visible).toBe(false)
})

it('waits for the value in the queue too, no longer than for any, and only over the item', async () => {
  const valued = (id: string, is: 'queued' | 'looking'): CopiedItemCard =>
    ({ ...card(id, true), worth: { is } }) as CopiedItemCard
  over.show(valued('one', 'queued'))
  await settle()
  window().ready()
  await vi.advanceTimersByTimeAsync(30_000)
  expect(window().visible).toBe(true)
  // Its turn came: the wait is still the same one.
  over.show(valued('one', 'looking'))
  await vi.advanceTimersByTimeAsync(14_900)
  expect(window()).toMatchObject({ visible: true, shows: 1, hides: 0 })
  await vi.advanceTimersByTimeAsync(300)
  expect(window().visible).toBe(false)

  over.show(valued('two', 'queued'))
  await settle()
  expect(window().visible).toBe(true)
  cursor = { x: 900, y: 500 }
  await vi.advanceTimersByTimeAsync(300)
  expect(window().visible).toBe(false)
})

it('another item takes the place of the first in the same window, which never goes away', async () => {
  await copy('one', true)
  window().ready()
  await vi.advanceTimersByTimeAsync(7000)
  cursor = { x: 900, y: 500 }
  await copy('two', true)
  expect(window().bounds).toEqual({ x: 928, y: 440, ...OVER_SIZE })
  await vi.advanceTimersByTimeAsync(7900)
  expect(window()).toMatchObject({ visible: true, shows: 1, hides: 0 })
  // Copied while the first was already leaving.
  await vi.advanceTimersByTimeAsync(110)
  await copy('three', true)
  await vi.advanceTimersByTimeAsync(1000)
  expect(window()).toMatchObject({ visible: true, shows: 1, hides: 0 })
  expect(opened).toHaveLength(1)
})

it('an answer that comes after the item left brings it back, and an old copy brings nothing', async () => {
  await copy('one')
  window().ready()
  await vi.advanceTimersByTimeAsync(21_000)
  expect(window().visible).toBe(false)
  over.show(card('one', true))
  expect(window().visible).toBe(true)

  over.show(card('two'))
  over.show(card('three'))
  await settle()
  expect(over.card()?.id).toBe('three')
})

it('shows only over the game', async () => {
  front = APP
  await copy('one', true)
  expect(opened).toHaveLength(0)
  // Going to the game later does not bring it.
  front = GAME
  over.show(card('one', true))
  await settle()
  expect(opened).toHaveLength(0)

  await copy('two', true)
  window().ready()
  expect(window().visible).toBe(true)
  front = APP
  await vi.advanceTimersByTimeAsync(500)
  expect(window().visible).toBe(false)

  front = GAME
  await copy('three')
  front = APP
  over.show(card('three', true))
  await vi.advanceTimersByTimeAsync(100)
  expect(window().visible).toBe(false)
})

it('does not show with the small window open, nor when the person turned it off', async () => {
  miniOpen = true
  await copy('one', true)
  miniOpen = false
  settings = { on: false, place: 'item' }
  await copy('two', true)
  expect(opened).toHaveLength(0)
})

it('goes to the monitor of the game, also when the cursor is on another', async () => {
  gamePlace = RIGHT
  cursor = { x: 3400, y: 800 }
  await copy('one', true)
  expect(window().bounds).toEqual({ x: 2972, y: 264, ...OVER_SIZE })
  cursor = { x: 300, y: 400 }
  await copy('two', true)
  expect(window().bounds).toEqual({ x: 1928, y: 8, ...OVER_SIZE })
})

it('is kept hidden for the next item, and given back after some minutes without any', async () => {
  await copy('one', true)
  window().ready()
  await vi.advanceTimersByTimeAsync(60_000)
  expect(window()).toMatchObject({ visible: false, destroyed: false })
  await copy('two', true)
  expect(opened).toHaveLength(1)
  await vi.advanceTimersByTimeAsync(200_000)
  expect(window().destroyed).toBe(true)
  expect(vi.getTimerCount()).toBe(0)
  await copy('three', true)
  expect(opened).toHaveLength(2)
})

it('says at each new copy whether the game hides it, and nothing when it would not show anyway', async () => {
  hidesOthers = true
  await copy('one')
  over.show(card('one', true))
  await settle()
  expect(hidden).toEqual([true])
  hidesOthers = false
  await copy('two')
  expect(hidden).toEqual([true, false])
  front = APP
  await copy('three')
  front = GAME
  settings = { on: false, place: 'item' }
  await copy('four')
  settings = { on: true, place: 'item' }
  miniOpen = true
  await copy('five')
  expect(hidden).toEqual([true, false])
})

it('leaves once the pointer goes away from the item, and nothing known later brings it back', async () => {
  await copy('one')
  window().ready()
  // A shaking hand.
  cursor = { x: 390, y: 440 }
  await vi.advanceTimersByTimeAsync(1000)
  expect(window().visible).toBe(true)
  cursor = { x: 470, y: 400 }
  await vi.advanceTimersByTimeAsync(300)
  expect(window().visible).toBe(false)
  cursor = { x: 300, y: 400 }
  over.show(card('one', true))
  await settle()
  expect(window().visible).toBe(false)
  await copy('two', true)
  expect(window().visible).toBe(true)
})

it('confirms where it was kept without moving, and comes back for it when it had left', async () => {
  const kept = { is: 'kept', slot: 'Ring 1', instead: [], already: false, character: null } as const
  await copy('one', true)
  window().ready()
  const { bounds } = window()
  cursor = { x: 340, y: 420 }
  await vi.advanceTimersByTimeAsync(7000)
  over.show({ ...card('one', true), kept })
  await vi.advanceTimersByTimeAsync(7000)
  expect(window()).toMatchObject({ visible: true, shows: 1, bounds })

  await copy('two', true)
  cursor = { x: 900, y: 500 }
  await vi.advanceTimersByTimeAsync(300)
  expect(window().visible).toBe(false)
  over.show({ ...card('two', true), kept })
  await settle()
  expect(window().visible).toBe(true)
})

it('gives time to read that it serves another build, and never comes back to say it', async () => {
  const serves = { className: 'lich', isAnother: false, gain: null, ready: true } as const
  await copy('one', true)
  window().ready()
  await vi.advanceTimersByTimeAsync(6000)
  over.show({ ...card('one', true), serves })
  await vi.advanceTimersByTimeAsync(6000)
  expect(over.card()).toMatchObject({ id: 'one', serves })
  await vi.advanceTimersByTimeAsync(2500)
  expect(over.card()).toBeNull()

  await copy('two', true)
  await vi.advanceTimersByTimeAsync(9000)
  over.show({ ...card('two', true), serves })
  expect(over.card()).toBeNull()
})

const press = (): Promise<void> => over.panel.toggle()
const isApart = (): boolean => {
  const { seen } = over.panel.place()!
  const { x, y } = window().bounds
  const card = over.cardAt()!
  return (
    x + card.x >= seen.x + seen.width ||
    x + card.x + card.width <= seen.x ||
    y + card.y >= seen.y + seen.height ||
    y + card.y + card.height <= seen.y
  )
}

it('opens the panel only when asked with the game in front, and nothing runs once it is closed', async () => {
  front = APP
  await press()
  expect(opened).toHaveLength(0)
  front = GAME
  await press()
  window().ready()
  expect(window().visible).toBe(true)
  expect(over.card()).toBeNull()
  await press()
  await vi.advanceTimersByTimeAsync(100)
  expect(window().destroyed).toBe(true)
  expect(vi.getTimerCount()).toBe(0)
  expect(panelChanges).toBe(2)
})

it('closes the panel when the game leaves the front, and does not bring it back', async () => {
  await press()
  window().ready()
  front = APP
  await vi.advanceTimersByTimeAsync(400)
  expect(window().destroyed).toBe(true)
  front = GAME
  await vi.advanceTimersByTimeAsync(5000)
  expect(opened).toHaveLength(1)
  expect(over.panel.place()).toBeNull()
})

it('shares its one window with the card, apart from it, and stays when the card leaves', async () => {
  cursor = { x: 200, y: 400 }
  await press()
  window().ready()
  const alone = window().bounds
  await copy('one', true)
  expect(opened).toHaveLength(1)
  expect(over.card()?.id).toBe('one')
  expect(isApart()).toBe(true)
  await vi.advanceTimersByTimeAsync(8_200)
  expect(over.card()).toBeNull()
  expect(window().visible).toBe(true)
  expect(window().bounds).toEqual(alone)
})

it('makes room for the panel when the card came first', async () => {
  cursor = { x: 30, y: 200 }
  await copy('one', true)
  window().ready()
  await press()
  expect(over.card()?.id).toBe('one')
  expect(isApart()).toBe(true)
})

it('never stays with another one the person opens over the game, also when both are still opening', async () => {
  let isOtherOpen = true
  const otherBegins = onlyOne.add(() => (isOtherOpen = false))
  await press()
  expect([isOtherOpen, over.panel.place() !== null]).toEqual([false, true])
  otherBegins()
  expect(over.panel.place()).toBeNull()
  const opening = press()
  otherBegins()
  await opening
  expect(over.panel.place()).toBeNull()
})

it('leaves nothing on the screen when its page breaks or the app closes', async () => {
  await press()
  window().ready()
  over.close()
  expect(window().destroyed).toBe(true)
  expect(over.panel.place()).toBeNull()
  expect(vi.getTimerCount()).toBe(0)
})
