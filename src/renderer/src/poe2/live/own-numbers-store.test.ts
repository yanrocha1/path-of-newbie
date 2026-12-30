// @vitest-environment happy-dom
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import {
  LIVE_OFF,
  type LastOwnNumbers,
  type LiveState,
  type OwnNumbers
} from '../../../../shared/poe2/live'
import { useBuild } from '../build/current-build'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { useLive } from './live-store'
import { measureWithNewPace, useOwnMeasuring, useOwnNumbers } from './own-numbers-store'

vi.mock('../build/calculated', () => ({ engineSelection: () => ({ spec: 1 }) }))

const asked: ((numbers: OwnNumbers) => void)[] = []
const numbers = vi.fn(() => new Promise<OwnNumbers>((resolve) => asked.push(resolve)))
const lastNumbers = vi.fn<() => Promise<LastOwnNumbers | null>>()
const of = (reason: 'not-known' | 'replaced' | 'low-memory' | 'engine-error'): OwnNumbers => ({
  status: 'not-calculated',
  reason
})
const reach = (level: number): void =>
  act(() => {
    const character = { level, taken: [1], source: 'game-log', at: null } as const
    useLive.setState({ state: { ...LIVE_OFF, on: true, character } satisfies LiveState })
  })
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
const answer = (at: number, what: OwnNumbers) => act(async () => asked[at]!(what))

beforeEach(() => {
  vi.useFakeTimers()
  numbers.mockClear()
  asked.length = 0
  lastNumbers.mockReset().mockResolvedValue(null)
  Object.assign(window, { api: { poe2Live: { numbers, lastNumbers } } })
  const none = { of: null, numbers: null, last: null }
  useOwnNumbers.setState({ 1: none, 2: none })
  usePoe2Preferences.setState({ character: 'build' })
  const build = { build: {}, told: { key: 'a' }, selection: {} }
  useBuild.setState(build as unknown as Parameters<typeof useBuild.setState>[0])
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

it('measures a run of changes once, and nothing at all while nobody shows it', async () => {
  reach(9)
  await wait(5000)
  expect(numbers).not.toHaveBeenCalled()
  const { unmount } = renderHook(() => useOwnMeasuring())
  for (let level = 10; level < 20; level += 1) {
    reach(level)
    await wait(300)
  }
  expect(numbers).not.toHaveBeenCalled()
  await wait(1200)
  expect(numbers).toHaveBeenCalledOnce()
  unmount()
  reach(21)
  await wait(5000)
  expect(numbers).toHaveBeenCalledOnce()
})

it('does not wait for ever when it goes back to what was already measured', async () => {
  const { result } = renderHook(() => useOwnMeasuring())
  reach(30)
  await wait(1200)
  await answer(0, of('low-memory'))
  expect(result.current).toEqual({ numbers: of('low-memory'), isMeasuring: false })
  reach(31)
  await wait(1200)
  reach(30)
  await answer(1, of('not-known'))
  expect(result.current).toEqual({ numbers: of('low-memory'), isMeasuring: false })
})

it('does not show as a failure one that a later one replaced', async () => {
  const { result } = renderHook(() => useOwnMeasuring())
  for (const level of [40, 41, 40]) {
    reach(level)
    await wait(1200)
  }
  expect(numbers).toHaveBeenCalledTimes(3)
  await answer(0, of('replaced'))
  expect(result.current).toEqual({ numbers: null, isMeasuring: true })
  await answer(2, of('low-memory'))
  expect(result.current.numbers).toEqual(of('low-memory'))
})

it('never shows the numbers of one build under another that is told the same way', async () => {
  const use = (importedAt: string): void =>
    act(() => {
      const next = { build: { source: { importedAt } }, told: { key: 'same' } }
      useBuild.setState(next as unknown as Parameters<typeof useBuild.setState>[0])
    })
  use('2026-01-01T00:00:00.000Z')
  reach(50)
  const { result } = renderHook(() => useOwnMeasuring())
  await wait(1200)
  await answer(0, of('low-memory'))
  expect(result.current.isMeasuring).toBe(false)
  use('2026-01-02T00:00:00.000Z')
  expect(result.current).toEqual({ numbers: null, isMeasuring: true })
  await wait(1200)
  expect(numbers).toHaveBeenCalledTimes(2)
})

const known = (life: number): LastOwnNumbers =>
  ({ status: 'calculated', stats: { resources: { life } } }) as unknown as LastOwnNumbers

it('asks again when main let go of the question and nothing newer was asked', async () => {
  const { result } = renderHook(() => useOwnMeasuring())
  reach(60)
  await wait(1200)
  await answer(0, of('replaced'))
  expect(result.current.isMeasuring).toBe(true)
  await wait(1500)
  expect(numbers).toHaveBeenCalledTimes(2)
  await answer(1, known(900))
  expect(result.current).toEqual({ numbers: known(900), isMeasuring: false })
})

it('stops asking when main never keeps the question', async () => {
  const { result } = renderHook(() => useOwnMeasuring())
  reach(61)
  await wait(1200)
  for (let time = 0; time < 6; time += 1) {
    await answer(time, of('replaced'))
    await wait(1500)
  }
  expect(result.current.isMeasuring).toBe(false)
  expect(numbers).toHaveBeenCalledTimes(6)
})

it('stops waiting for an engine that does not answer, and takes the answer if it comes', async () => {
  const { result } = renderHook(() => useOwnMeasuring())
  reach(62)
  await wait(1200)
  await wait(45_000)
  expect(result.current).toEqual({ numbers: of('engine-error'), isMeasuring: false })
  await answer(0, known(950))
  expect(result.current).toEqual({ numbers: known(950), isMeasuring: false })
})

it('keeps the last numbers while it measures again, never those of another build', async () => {
  const { result } = renderHook(() => useOwnMeasuring())
  reach(63)
  await wait(1200)
  await answer(0, known(1000))
  reach(64)
  expect(result.current).toEqual({ numbers: null, isMeasuring: true, last: known(1000) })
  act(() => {
    const other = { build: { source: { importedAt: 'other' } }, told: { key: 'other' } }
    useBuild.setState(other as unknown as Parameters<typeof useBuild.setState>[0])
  })
  expect(result.current).toEqual({ numbers: null, isMeasuring: true })
})

it('shows those of before the app was closed until the new ones come, and never in their place', async () => {
  const use = (key: string): void =>
    act(() => {
      const next = { build: { source: { importedAt: key } }, told: { key } }
      useBuild.setState(next as unknown as Parameters<typeof useBuild.setState>[0])
    })
  lastNumbers.mockResolvedValue(known(700))
  use('kept')
  reach(70)
  const { result } = renderHook(() => useOwnMeasuring())
  await wait(0)
  expect(numbers).not.toHaveBeenCalled()
  expect(result.current).toEqual({ numbers: null, isMeasuring: true, last: known(700) })
  await wait(1200)
  await answer(0, known(800))
  expect(result.current).toEqual({ numbers: known(800), isMeasuring: false })

  // The file answers after the engine did, and one of another build is not told of this one.
  let late: (numbers: LastOwnNumbers) => void = () => {}
  lastNumbers.mockReturnValue(new Promise((resolve) => (late = resolve)))
  use('slow file')
  await wait(1200)
  await answer(1, known(900))
  await act(async () => late(known(700)))
  reach(71)
  expect(result.current.last).toEqual(known(900))
  use('another')
  expect(result.current.last).toBeUndefined()
})

it('measures each set of weapons apart, and never shows one as the other', async () => {
  reach(60)
  const { result, rerender } = renderHook(({ set }) => useOwnMeasuring(true, set), {
    initialProps: { set: 1 as 1 | 2 }
  })
  await wait(1200)
  await answer(0, known(1000))
  rerender({ set: 2 })
  expect(result.current).toEqual({ numbers: null, isMeasuring: true })
  await wait(1200)
  expect(numbers).toHaveBeenLastCalledWith(2)
  await answer(1, known(900))
  expect(result.current.numbers).toEqual(known(900))
  rerender({ set: 1 })
  expect(result.current).toEqual({ numbers: known(1000), isMeasuring: false })
})

it('measures again when the person says how they play what is only estimated', async () => {
  reach(9)
  renderHook(() => useOwnMeasuring())
  await wait(1200)
  await answer(0, of('low-memory'))
  expect(numbers).toHaveBeenCalledOnce()
  act(measureWithNewPace)
  await wait(1200)
  expect(numbers).toHaveBeenCalledTimes(2)
})
