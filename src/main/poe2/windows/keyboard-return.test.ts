import { beforeEach, expect, it, vi } from 'vitest'
import { followKeyboard } from './keyboard-return'

const MINI = 7
const GAME = 100
const BAR = 200

/** Two windows on the screen: the game, and a bar that is always on top of it. */
const screen = { front: GAME, open: new Set([GAME, BAR]), refuses: false }
const blur = vi.fn(() => void (screen.front = BAR))

function openMini(load?: () => null) {
  const told = new Map<string | number, () => void>()
  const handle = Buffer.alloc(8)
  handle.writeBigInt64LE(BigInt(MINI))
  const keyboard = followKeyboard(
    {
      webContents: { on: (name: string, tell: () => void) => told.set(name, tell) } as never,
      hookWindowMessage: (message, tell) => void told.set(message, tell as () => void),
      getNativeWindowHandle: () => handle,
      isDestroyed: () => false,
      isFocused: () => screen.front === MINI,
      blur
    },
    load ??
      (() => ({
        front: () => screen.front,
        exists: (window) => screen.open.has(window),
        bring: (window) => {
          if (!screen.refuses) {
            screen.front = window
          }
          return !screen.refuses
        }
      }))
  )
  return { ...keyboard, mouseOver: () => told.get('before-mouse-event')?.() }
}

beforeEach(() => {
  Object.assign(screen, { front: GAME, open: new Set([GAME, BAR]), refuses: false })
  blur.mockClear()
})

it('gives the keyboard back to the game, not to a bar that is above it', () => {
  const mini = openMini()
  mini.look()
  screen.front = MINI
  mini.mouseOver()
  mini.giveBack()
  expect(screen.front).toBe(GAME)
  expect(blur).not.toHaveBeenCalled()
})

it('goes by who was in front when the mouse came over it, not when it opened', () => {
  const mini = openMini()
  mini.look()
  screen.open.add(300)
  screen.front = 300
  mini.mouseOver()
  screen.front = MINI
  mini.giveBack()
  expect(screen.front).toBe(300)
})

it.each([
  ['that window is gone', () => void screen.open.delete(GAME)],
  ['Windows refuses', () => void (screen.refuses = true)]
])('lets the next window have it when %s', (_why, happen) => {
  const mini = openMini()
  mini.look()
  screen.front = MINI
  happen()
  mini.giveBack()
  expect(blur).toHaveBeenCalledOnce()
})

it('still lets go of it when Windows cannot be asked', () => {
  const mini = openMini(() => null)
  mini.look()
  screen.front = MINI
  mini.giveBack()
  expect(blur).toHaveBeenCalledOnce()
})

it('moves nothing while the small window does not have the keyboard', () => {
  const mini = openMini()
  mini.look()
  screen.front = BAR
  mini.giveBack()
  expect(screen.front).toBe(BAR)
  expect(blur).not.toHaveBeenCalled()
})
