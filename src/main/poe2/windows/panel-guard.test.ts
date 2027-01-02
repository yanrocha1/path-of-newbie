import { expect, it } from 'vitest'
import { BEAT, createWatcher, IS_OPEN, LET_GO, newSignals } from './panel-guard-signals'

it('lets the clicks of the game through once, only after the app said nothing for three seconds', () => {
  const signals = newSignals()
  const let_: number[] = []
  const look = createWatcher(signals, (window) => void let_.push(window))
  const looks = (times: number): void => Array.from({ length: times }).forEach(look)
  looks(20)
  expect(let_).toEqual([])

  signals.window[0] = 77
  signals.state[IS_OPEN] = 1
  for (let half = 0; half < 20; half += 1) {
    signals.state[BEAT] += 1
    look()
  }
  looks(5)
  expect(let_).toEqual([])
  looks(10)
  expect(let_).toEqual([77])
  expect(signals.state[LET_GO]).toBe(1)

  // Opened again: another window, and the count begins anew.
  signals.window[0] = 78
  signals.state[LET_GO] = 0
  signals.state[BEAT] += 1
  looks(6)
  expect(let_).toEqual([77])
  looks(1)
  expect(let_).toEqual([77, 78])
  signals.state[LET_GO] = 0
  signals.state[IS_OPEN] = 0
  looks(20)
  expect(let_).toEqual([77, 78])
})
