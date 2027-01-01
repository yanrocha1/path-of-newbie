import { beforeEach, describe, expect, it, vi } from 'vitest'
import { followKeyboard } from './keyboard-return'
import { createRestApp } from './rest-app'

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

describe('the first press in it', () => {
  const APP = 1
  const UNSEEN = 9
  /** As both Windows did in clique-na-busca.yml: the app gets to the front with its active window, and only
   *  then goes to the one pressed. */
  function pretendWindows(active: number) {
    const now = { active, front: GAME, above: [MINI, GAME, APP], made: 0 }
    const raise = (window: number): void => {
      if (now.above.includes(window)) {
        now.above = [window, ...now.above.filter((one) => one !== window)]
      }
    }
    const rest = createRestApp(() => ({
      active: () => now.active,
      front: () => now.front,
      activate: (window) => void (now.active = window),
      makeUnseen: () => {
        now.made += 1
        return UNSEEN
      }
    }))
    const told = new Map<string | number, () => void>()
    const mini = followKeyboard(
      {
        webContents: { on: (name: string, tell: () => void) => told.set(name, tell) } as never,
        hookWindowMessage: () => {},
        getNativeWindowHandle: () => Buffer.alloc(8, MINI),
        isDestroyed: () => false,
        isFocused: () => now.active === MINI,
        blur
      },
      () => null,
      rest
    )
    const press = (window: number): void => {
      if (window === MINI) {
        told.get('before-mouse-event')?.()
      }
      if (window !== GAME) {
        raise(now.active)
      }
      raise(window)
      now.front = window
      now.active = window === GAME ? 0 : window
    }
    return { now, mini, press }
  }

  it.each([
    ['never had the focus', APP],
    ['had it and lost it', 0]
  ])('leaves the app behind the game when the app %s', (_, active) => {
    const { now, mini, press } = pretendWindows(active)
    mini.look()
    press(MINI)
    expect(now.above).toEqual([MINI, GAME, APP])
  })

  it('leaves it behind also when the app became the active one meanwhile', () => {
    const { now, mini, press } = pretendWindows(APP)
    mini.look()
    now.active = APP
    press(MINI)
    expect(now.above).toEqual([MINI, GAME, APP])
    expect(now.made).toBe(1)
  })

  it('takes nothing from the app while the person is in it', () => {
    const { now, mini, press } = pretendWindows(0)
    press(APP)
    mini.look()
    expect(now).toMatchObject({ active: APP, front: APP, made: 0 })
  })
})
