// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { moveOnce, playMoment, watchMotion } from './motion'
import { watchSymbols } from './symbol-turns'

// A screen left open must go quiet by itself, and never light two symbols at once.
const NAMES = ['life', 'shield', 'mana', 'spirit', 'damage', 'heat', 'unique']
let isFocused = true
let began: { at: number; name: string; ends: number }[] = []
let ended: { at: number; name: string }[] = []
let stops: (() => void)[] = []

function animate(this: Element, _frames: unknown, { duration }: { duration: number }) {
  const name = this.closest<HTMLElement>('[data-gesture]')?.dataset.gesture ?? ''
  if (began.at(-1)?.at !== Date.now()) {
    began.push({ at: Date.now(), name, ends: Date.now() + duration })
  }
  return pretendMove(duration, () => {
    ended.push({ at: Date.now(), name })
  })
}
/** Ends by itself after its time, or at once when told to finish. */
function pretendMove(duration: number, onFinish = (): void => {}) {
  const move = { playState: 'running', finish: () => {}, finished: Promise.resolve() }
  move.finished = new Promise((done) => {
    const end = (): void => {
      move.playState = 'finished'
      done()
    }
    const byItself = setTimeout(end, duration)
    move.finish = () => {
      clearTimeout(byItself)
      onFinish()
      end()
    }
  })
  return move
}
const placeOf = (name: string): Element => document.querySelector(`[data-gesture='${name}']`)!
/** What tells of something, as the change of a number, inside the place of a symbol. */
function tellIn(place: Element, duration: number): Animation | null {
  const words = document.createElement('span')
  words.animate = () => pretendMove(duration) as unknown as Animation
  place.append(words)
  return moveOnce(words, [{ opacity: 0 }], { duration })
}

beforeEach(() => {
  vi.useFakeTimers({ now: 0 })
  isFocused = true
  began = []
  ended = []
  document.body.innerHTML = `<main>${NAMES.map(
    (name) =>
      `<div data-gesture="${name}"><span class="living"><span class="symbol-light"><i class="glow"></i><i class="fill"><b></b></i></span><svg></svg></span></div>`
  ).join('')}</main>`
  Element.prototype.animate = animate as unknown as Element['animate']
  vi.spyOn(document, 'hasFocus').mockImplementation(() => isFocused)
  // Each symbol answers for itself: nothing covers it.
  let asked: Element | null = null
  const ask = (element: Element): void => void (asked = element)
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    ask(this)
    return new DOMRect(0, 0, 10, 10)
  })
  document.elementFromPoint = () => asked
  const screen = document.querySelector('main')!
  stops = [watchMotion(true), watchSymbols(screen)]
})
afterEach(async () => {
  stops.forEach((stop) => stop())
  // What still moves is known to the whole module, and would be there for the next one.
  await vi.runAllTimersAsync()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

it('goes through the numbers as it opens, then one at a time with long pauses, then rests', async () => {
  await vi.advanceTimersByTimeAsync(10 * 60_000)
  expect(began.slice(0, 6).map(({ name }) => name)).toEqual(NAMES.slice(0, 6))
  const turns = began.slice(6)
  expect(turns.length).toBeGreaterThanOrEqual(2)
  turns.forEach(({ at }, index) => {
    const before = began[index + 5]!
    expect(at).toBeGreaterThan(before.ends)
    if (index > 0) {
      expect(at - before.at).toBeGreaterThanOrEqual(14_000)
    }
  })
  expect(began.at(-1)!.at).toBeLessThanOrEqual(60_000)
  expect(vi.getTimerCount()).toBe(0)

  const rested = began.length
  dispatchEvent(new Event('pointermove'))
  await vi.advanceTimersByTimeAsync(21_000)
  expect(began.length).toBe(rested + 1)
})

it('starts nothing and keeps no timer while the window is not in use', async () => {
  await vi.advanceTimersByTimeAsync(1000)
  const before = began.length
  isFocused = false
  dispatchEvent(new Event('blur'))
  await vi.advanceTimersByTimeAsync(60_000)
  expect(began.length).toBe(before)
  expect(vi.getTimerCount()).toBe(0)
})

it('puts out the light of a symbol as its number tells the change, and only that one', async () => {
  await vi.advanceTimersByTimeAsync(700)
  expect(began.map(({ name }) => name)).toEqual(['life'])
  tellIn(placeOf('mana'), 960)
  expect(ended).toEqual([])
  tellIn(placeOf('life'), 960)
  expect(new Set(ended.map(({ name }) => name))).toEqual(new Set(['life']))
})

it('waits for what is told to end, and then goes on with the symbol that was next', async () => {
  await vi.advanceTimersByTimeAsync(100)
  playMoment('piece', () => [tellIn(placeOf('unique'), 820)])
  placeOf('unique').dispatchEvent(
    Object.assign(new Event('pointerover', { bubbles: true }), { pointerType: 'mouse' })
  )
  await vi.advanceTimersByTimeAsync(800)
  expect(began).toEqual([])
  await vi.advanceTimersByTimeAsync(700)
  expect(began.map(({ name }) => name)).toEqual(['life'])
})

it.each([
  ['the window is not in use', () => (isFocused = false), () => (isFocused = true)],
  ['the person turns it off', () => stops.shift()!(), () => {}]
])('leaves nothing for later when %s as the screen opens', async (_what, quit, comeBack) => {
  await vi.advanceTimersByTimeAsync(700)
  expect(began.length).toBe(1)
  quit()
  if (isFocused) {
    stops.unshift(watchMotion(false))
  }
  dispatchEvent(new Event('blur'))
  await vi.advanceTimersByTimeAsync(0)
  expect(vi.getTimerCount()).toBe(0)
  dispatchEvent(new Event('pointermove'))
  expect(vi.getTimerCount()).toBe(0)

  comeBack()
  stops.shift()!()
  stops.unshift(watchMotion(true))
  dispatchEvent(new Event('focus'))
  await vi.advanceTimersByTimeAsync(13_900)
  expect(began.length).toBe(1)
  await vi.advanceTimersByTimeAsync(6200)
  expect(began.length).toBe(2)
})
