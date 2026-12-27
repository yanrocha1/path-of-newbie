import { expect, it, vi } from 'vitest'
import type { LiveMemory } from './live-memory'
import { missedByAi } from './missed-by-ai'

const following = (ai?: boolean): LiveMemory => ({ ai }) as LiveMemory

it('offers to turn it on only after an answer needed it, and is over once it is on', () => {
  const tell = vi.fn()
  const missed = missedByAi(tell)
  expect(missed.part(null)).toEqual({})
  missed.miss()
  expect(tell).toHaveBeenCalledOnce()
  expect(missed.part(null)).toEqual({ aiMissed: true })
  expect(missed.part(following(false))).toEqual({ aiMissed: true })
  expect(missed.part(following(true))).toEqual({})
  // Turned off later on purpose: nobody asked for it since.
  expect(missed.part(null)).toEqual({})
})
