// What a copied item is worth, with invented values.
import type { CopiedItemCard } from '../../../../shared/poe2/copied-item'
import type { CopiedWorth, TradeQuery } from '../../../../shared/poe2/trade'
import { CARD, inApp } from './pretend-app.fixture-data'

const search: TradeQuery = {
  status: { option: 'available' },
  type: 'Sapphire Ring',
  stats: [],
  filters: { type_filters: { filters: {} } }
}
const RANGE: Extract<CopiedWorth, { is: 'range' }> = {
  is: 'range',
  total: 37,
  at: 0,
  league: 'Pretend League',
  search,
  low: 0.7,
  high: 1.1,
  currency: 'exalted',
  trust: 'high',
  why: 'many-near',
  sellers: 9
}
const worth = (one: CopiedWorth, language: 'pt' | 'en' = 'pt') =>
  inApp({ language, isNew: true, card: { ...CARD, asksWorth: true, worth: one } })

export const range = worth(RANGE)
export const rangeEnglish = worth(RANGE, 'en')
export const divine = worth({
  ...RANGE,
  low: 9,
  high: 12,
  currency: 'divine',
  also: [
    { low: 90, high: 120, currency: 'chaos' },
    { low: 1800, high: 2400, currency: 'exalted' }
  ]
})
export const queued = worth({ is: 'queued', search })
export const weak = worth({
  ...RANGE,
  low: 3,
  high: 4,
  total: 2,
  trust: 'low',
  why: 'few-sellers',
  sellers: 2
})
export const looking = worth({ is: 'looking', search })
export const stopped = worth({ is: 'stopped', until: 0, search })
export const identify = worth({ is: 'identify' })

const PILE: CopiedItemCard = {
  ...CARD,
  head: {
    name: 'Orb of Alchemy',
    base: null,
    kind: null,
    rarity: 'normal',
    unusable: false
  },
  text: 'Item Class: Stackable Currency\r\nRarity: Currency\r\nOrb of Alchemy\r\n--------\r\nStack Size: 12/20',
  price: {
    is: 'price',
    amount: 0.4,
    currency: 'exalted',
    uncertain: false,
    at: Date.parse('2030-01-02T17:49:00Z'),
    league: 'Pretend League',
    pile: 12
  },
  result: { ...CARD.result!, answer: 'cannot-tell', why: 'not-equipment', place: null, reasons: [] }
}
const UNIQUE: CopiedItemCard = {
  ...CARD,
  head: {
    name: 'Invented Bond',
    base: 'Sapphire Ring',
    kind: 'ring',
    rarity: 'unique',
    unusable: false
  },
  price: {
    is: 'price',
    amount: 3.4,
    currency: 'divine',
    uncertain: false,
    at: Date.parse('2030-01-02T17:49:00Z'),
    league: 'Pretend League'
  }
}
const unique = (one: CopiedWorth | undefined, language: 'pt' | 'en' = 'pt') =>
  inApp({ language, isNew: true, card: { ...UNIQUE, ...(one && { worth: one }) } })
export const uniqueRange = unique({
  ...RANGE,
  low: 9,
  high: 12,
  currency: 'divine',
  also: [
    { low: 90, high: 120, currency: 'chaos' },
    { low: 1800, high: 2400, currency: 'exalted' }
  ]
})
export const uniqueLooking = unique({ is: 'looking', search })
export const uniqueEnglish = unique({ is: 'looking', search }, 'en')
export const uniqueFailed = unique({ is: 'failed', search })
export const uniqueFew = unique({
  ...RANGE,
  low: 3,
  high: 4,
  total: 2,
  trust: 'low',
  why: 'few-sellers',
  sellers: 2
})
export const uniqueFixed = unique(undefined)

export const pile = inApp({ isNew: true, card: PILE })
export const settings = inApp({ over: 'settings', asksSite: true, press: ['Geral'] })
export const told = inApp({ asksSite: true, untold: true })
export const toldEnglish = inApp({ asksSite: true, untold: true, language: 'en' })
