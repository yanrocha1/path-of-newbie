import { expect, it } from 'vitest'
import type { CopiedWorth } from '../../../shared/poe2/trade'
import { createCurveBeside, withGuess } from './curve-beside'

const search = {
  status: { option: 'securable' },
  stats: [],
  filters: { type_filters: { filters: {} } }
} as const
const RANGE: CopiedWorth = {
  is: 'range',
  low: 50,
  high: 60,
  currency: 'divine',
  sellers: 2,
  total: 7,
  trust: 'low',
  why: 'spread',
  at: 0,
  league: 'L',
  search
}
const SAID = {
  low: 200,
  middle: 300,
  high: 600,
  trust: 'low',
  from: 'both',
  isApart: false,
  isLeast: false,
  isStale: false
} as const

it('keeps what was just read only after it was compared, so a search never agrees with itself', async () => {
  const done: string[] = []
  const beside = createCurveBeside(
    {
      first: async () => null,
      together: async () => {
        done.push('compared')
        return SAID
      },
      keep: async (raw) => void done.push(`kept ${String(raw)}`),
      erase: async () => {}
    },
    (coin) => ({ divine: 10, chaos: 2, exalted: 1 })[coin] ?? null
  )
  beside.seen('one')
  expect(await beside.held('text', RANGE, [])).toMatchObject({ low: 20, high: 60 })
  beside.keepSeen()
  beside.keepSeen()
  expect(done).toEqual(['compared', 'kept one'])
})

it('lets the search answer when the curve breaks, and guesses only while there is no answer', async () => {
  const broken = createCurveBeside(
    {
      first: () => Promise.reject(new Error('no file')),
      together: () => Promise.reject(new Error('no file')),
      keep: async () => {},
      erase: async () => {}
    },
    () => 1
  )
  expect(await broken.guess('text')).toBeNull()
  expect(await broken.held('text', RANGE, [])).toBe(RANGE)
  const guess = { low: 1, middle: 2, high: 3, currency: 'divine' } as const
  expect(withGuess({ is: 'looking', search }, guess)).toMatchObject({ guess })
  expect(withGuess(RANGE, guess)).toBe(RANGE)
})
