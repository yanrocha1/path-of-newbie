// @vitest-environment happy-dom
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { LIVE_OFF, type LiveState, type OwnNumbers } from '../../../../shared/poe2/live'
import { useBuild } from '../build/current-build'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { useLive } from './live-store'
import { useOwnMeasuring, useOwnNumbers } from './own-numbers-store'

vi.mock('../build/calculated', () => ({ engineSelection: () => ({ spec: 1 }) }))

const asked: ((numbers: OwnNumbers) => void)[] = []
const numbers = vi.fn(() => new Promise<OwnNumbers>((resolve) => asked.push(resolve)))
const of = (reason: 'not-known' | 'replaced' | 'low-memory'): OwnNumbers => ({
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
  Object.assign(window, { api: { poe2Live: { numbers } } })
  useOwnNumbers.setState({ of: null, numbers: null })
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
  const { unmount } = renderHook(useOwnMeasuring)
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
  const { result } = renderHook(useOwnMeasuring)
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
  const { result } = renderHook(useOwnMeasuring)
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
  const { result } = renderHook(useOwnMeasuring)
  await wait(1200)
  await answer(0, of('low-memory'))
  expect(result.current.isMeasuring).toBe(false)
  use('2026-01-02T00:00:00.000Z')
  expect(result.current).toEqual({ numbers: null, isMeasuring: true })
  await wait(1200)
  expect(numbers).toHaveBeenCalledTimes(2)
})
