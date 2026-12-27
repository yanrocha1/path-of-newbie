// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { canMove, moveOnce, playMoment, watchMotion, type Moment } from './motion'

// Moving behind the game would cost the person frames, and nobody would see why.
let isFocused = true
let isCalm = false
let stop = (): void => {}
const finish = vi.fn()
const animate = vi.fn(() => ({ finish, finished: new Promise(() => {}) }))
const element = { animate } as unknown as Element
const move = (): Animation | null => moveOnce(element, [{ opacity: 0 }], { duration: 100 })

beforeEach(() => {
  isFocused = true
  isCalm = false
  vi.clearAllMocks()
  vi.spyOn(document, 'hasFocus').mockImplementation(() => isFocused)
  vi.stubGlobal('matchMedia', () => ({
    matches: isCalm,
    addEventListener: () => {},
    removeEventListener: () => {}
  }))
})
afterEach(() => {
  stop()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it('ends what moves when the window loses the focus, and moves nothing until it is back', () => {
  stop = watchMotion(true)
  expect(move()).not.toBeNull()
  isFocused = false
  dispatchEvent(new Event('blur'))
  expect(finish).toHaveBeenCalledTimes(1)
  expect(document.documentElement.dataset.poe2Motion).toBe('still')
  expect(move()).toBeNull()
  isFocused = true
  dispatchEvent(new Event('focus'))
  expect(canMove()).toBe(true)
})

it.each([
  ['the person', false, false],
  ['the system', true, true]
])('moves nothing when %s asked for none', (_who, isWanted, calm) => {
  isCalm = calm
  stop = watchMotion(isWanted)
  expect(document.documentElement.dataset.poe2Motion).toBe('off')
  expect(move()).toBeNull()
  expect(animate).not.toHaveBeenCalled()
})

it('shows only the rarest of what comes together, and keeps nothing for later', () => {
  stop = watchMotion(true)
  const shown: string[] = []
  const ends: string[] = []
  const happen = (moment: Moment): void =>
    playMoment(moment, () => {
      const move = { playState: 'running', finished: new Promise(() => {}), finish: () => {} }
      move.finish = () => {
        move.playState = 'finished'
        ends.push(moment)
      }
      shown.push(moment)
      const moving = { animate: () => move } as unknown as Element
      return [moveOnce(moving, [{ opacity: 0 }], { duration: 100 })]
    })
  happen('item')
  happen('face')
  expect(shown).toEqual(['item'])
  happen('phase')
  expect(ends).toEqual(['item'])
  happen('piece')
  expect(shown).toEqual(['item', 'phase'])
  isFocused = false
  dispatchEvent(new Event('blur'))
  happen('welcome')
  isFocused = true
  dispatchEvent(new Event('focus'))
  expect(shown).toEqual(['item', 'phase'])
})
