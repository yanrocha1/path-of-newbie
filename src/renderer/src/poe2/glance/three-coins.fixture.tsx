// The value in the three coins, over the game and in Playing. Items, ads and rates are invented.
import type { CopiedItemCard } from '../../../../shared/poe2/copied-item'
import { priceOfStack, priceOfUnique, type Prices } from '../../../../shared/poe2/prices'
import { listedRange, type CopiedWorth, type TradeQuery } from '../../../../shared/poe2/trade'
import { CARD, inApp } from '../playing/pretend-app.fixture-data'
import { overTheGame } from './over-the-game.fixture-data'

const RATES = { exalted: 1, chaos: 12, divine: 240 }
const PRICES: Prices = {
  is: 'ready',
  league: 'Pretend League',
  at: 0,
  rates: RATES,
  prices: { 'Invented Halo\nFelt Cap': { value: 3.4, currency: 'divine', uncertain: true } },
  stacks: { at: 0, currency: 'divine', prices: { 'Orb of Alchemy': 0.002, 'Divine Orb': 1 } }
}
const search: TradeQuery = {
  status: { option: 'available' },
  type: 'Sapphire Ring',
  stats: [],
  filters: { type_filters: { filters: {} } }
}

type Ad = readonly [number, keyof typeof RATES]
function asked(ads: readonly Ad[], total: number, hasRates = true): CopiedWorth {
  const range = listedRange(
    ads.map(([amount, currency]) => ({ amount, currency, instant: true })),
    (one) =>
      one === 'exalted'
        ? 1
        : hasRates
          ? (Object.entries(RATES).find(([name]) => name === one)?.[1] ?? null)
          : null
  )
  return range
    ? { is: 'range', ...range, total, at: 0, league: 'Pretend League', search }
    : { is: 'no-price', search }
}

const RING: CopiedItemCard = {
  ...CARD,
  head: { name: 'Doom Loop', base: 'Sapphire Ring', kind: 'ring', rarity: 'rare', unusable: false },
  asksWorth: true,
  result: {
    ...CARD.result!,
    answer: 'not-better',
    why: null,
    alone: null,
    against: 'mine',
    place: { slot: 'Ring 1', out: 'Old Loop, Iron Ring', skill: null },
    needs: [],
    reasons: [
      { is: 'number', what: 'life', minion: false, before: 1420, after: 1351, better: false },
      { is: 'number', what: 'fire', minion: false, before: 75, after: 58, better: false }
    ],
    moreWorse: 0,
    also: null,
    unread: null,
    unsure: false,
    missed: [],
    again: [],
    sale: { answer: 'check-price', why: 'some-wanted' }
  }
}
const ring = (id: string, worth: CopiedWorth): CopiedItemCard => ({ ...RING, id, worth })
const CHEAP = ring('coins-cheap', asked([[0.4, 'exalted'], [0.5, 'exalted'], [0.8, 'exalted'], [1, 'exalted']], 64)) // prettier-ignore
const MIDDLE = ring('coins-middle', asked([[4, 'chaos'], [5, 'chaos'], [6, 'chaos'], [80, 'exalted']], 41)) // prettier-ignore
const DEAR = ring('coins-dear', asked([[14, 'divine'], [15, 'divine'], [17, 'divine'], [18, 'divine']], 23)) // prettier-ignore
const FEW = ring(
  'coins-few',
  asked(
    [
      [1.5, 'divine'],
      [900, 'exalted']
    ],
    2
  )
)
const NO_RATES = ring('coins-no-rates', asked([[4, 'chaos'], [5, 'chaos'], [6, 'chaos'], [6, 'chaos']], 41, false)) // prettier-ignore

const price = priceOfUnique(PRICES, 'Invented Halo', 'Felt Cap')
const unique = (id: string, worth?: CopiedWorth): CopiedItemCard => ({
  ...RING,
  id,
  head: { ...RING.head, name: 'Invented Halo', base: 'Felt Cap', kind: 'helmet', rarity: 'unique' },
  ...(price && { price }),
  ...(worth && { worth })
})
function pile(name: string, size: string): CopiedItemCard {
  const text = `Item Class: Stackable Currency\nRarity: Currency\n${name}\n--------\nStack Size: ${size}`
  const each = priceOfStack(PRICES, text, 0)
  const { asksWorth: _none, ...card } = RING
  return {
    ...card,
    id: `coins-${name}`,
    head: { name, base: null, kind: null, rarity: 'normal', unusable: false },
    text,
    ...(each && { price: each }),
    result: {
      ...CARD.result!,
      answer: 'cannot-tell',
      why: 'not-equipment',
      place: null,
      reasons: []
    }
  }
}

export const cheap = overTheGame(CHEAP, 'dark')
export const middle = overTheGame(MIDDLE, 'dark')
export const dear = overTheGame(DEAR, 'dark')
export const cheapLight = overTheGame(CHEAP, 'light')
export const few = overTheGame(FEW, 'dark')
export const noRates = overTheGame(NO_RATES, 'dark')
export const waiting = overTheGame(ring('coins-waiting', { is: 'looking', search }), 'dark')
export const uniqueName = overTheGame(unique('coins-unique'), 'dark')
export const uniqueFailed = overTheGame(unique('coins-failed', { is: 'failed', search }), 'dark')
export const uniqueStopped = overTheGame(
  unique('coins-stopped', { is: 'stopped', until: 0, search }),
  'dark'
)
export const uniqueNoPrice = overTheGame(
  unique('coins-no-price', { is: 'no-price', search }),
  'dark'
)
export const alchemy = overTheGame(pile('Orb of Alchemy', '12/20'), 'dark')
export const divineOrb = overTheGame(pile('Divine Orb', '3/10'), 'dark')

export const playingCheap = inApp({ isNew: true, card: CHEAP })
export const playingMiddle = inApp({ isNew: true, card: MIDDLE })
export const playingDear = inApp({ isNew: true, card: DEAR })
export const playingDearEnglish = inApp({ isNew: true, card: DEAR, language: 'en' })
export const playingWaiting = inApp({
  isNew: true,
  card: ring('coins-waiting', { is: 'looking', search })
})
