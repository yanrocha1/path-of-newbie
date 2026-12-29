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

it('does not wait for a file that is held', async () => {
  const never = () => new Promise<never>(() => {})
  const stuck = createCurveBeside(
    { first: never, together: never, keep: never, erase: never },
    () => 1
  )
  expect(await stuck.guess('text')).toBeNull()
  expect(await stuck.held('text', RANGE, [])).toBe(RANGE)
})

const chest = (sockets: string, ...ending: readonly string[]): string =>
  [
    'Item Class: Body Armours',
    'Rarity: Rare',
    'Pretend Shroud',
    'Vile Robe',
    '--------',
    'Energy Shield: 950',
    '--------',
    `Sockets: ${sockets}`,
    '--------',
    'Item Level: 82',
    '--------',
    ...ending
  ].join('\n')
const ES = '+90 to maximum Energy Shield'

it.each([
  [
    'a line of its corruption',
    chest(
      'S S ',
      '+2 to Level of all Spell Skills (enchant)',
      '--------',
      ES,
      '--------',
      'Corrupted'
    )
  ],
  ['a fractured line', chest('S S ', `${ES} (fractured)`, '--------', 'Fractured Item')],
  ['a place for runes more', chest('S S S ', ES)],
  ['what is sanctified', chest('S S ', ES, '--------', 'Sanctified')]
])('never lets the curve pull down a piece with %s', async (_what, text) => {
  const beside = createCurveBeside(
    {
      first: async () => null,
      together: async () => ({ ...SAID, low: 33, high: 600, isApart: true }),
      keep: async () => {},
      erase: async () => {}
    },
    (coin) => ({ divine: 10, exalted: 1 })[coin] ?? null
  )
  expect(await beside.held(text, RANGE, [])).toBe(RANGE)
  expect(await beside.held(chest('S S ', ES), RANGE, [])).toMatchObject({ low: 3.3 })
})
