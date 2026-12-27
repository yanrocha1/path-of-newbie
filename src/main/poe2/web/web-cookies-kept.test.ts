import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { keepCookiesSoon } from './web-cookies-kept'

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

it('writes what changed within a second, once for many, and again for what comes later', async () => {
  let changed = (): void => undefined
  const flushStore = vi.fn(async () => undefined)
  keepCookiesSoon({ flushStore, on: (_event, heard) => void (changed = heard) })
  changed()
  changed()
  expect(flushStore).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(1_000)
  expect(flushStore).toHaveBeenCalledOnce()
  // A site that never stops changing them is still written.
  flushStore.mockRejectedValueOnce(new Error('disk'))
  const said = vi.spyOn(console, 'error').mockReturnValue()
  changed()
  await vi.advanceTimersByTimeAsync(1_000)
  changed()
  await vi.advanceTimersByTimeAsync(1_000)
  expect(flushStore).toHaveBeenCalledTimes(3)
  expect(said).toHaveBeenCalledOnce()
})
