// Ctrl+C on what nobody wears, in the app and over the game. Items, values and rates are invented.
import {
  aboutItem,
  headOfItem,
  type CopiedGemPlace,
  type CopiedItemCard
} from '../../../../shared/poe2/copied-item'
import { UNWORN_ITEMS } from '../../../../shared/poe2/copied-item/any-item.test-support'
import { TABLETS } from '../../../../shared/poe2/copied-item/tablets.test-support'
import { priceOfStack, type Prices } from '../../../../shared/poe2/prices'
import { listedRange, type CopiedWorth, type TradeQuery } from '../../../../shared/poe2/trade'
import { CARD, inApp } from '../playing/pretend-app.fixture-data'
import { overTheGame } from './over-the-game.fixture-data'

const RATES: Readonly<Record<string, number>> = { exalted: 1, chaos: 12, divine: 240 }
const PRICES: Prices = {
  is: 'ready',
  league: 'Pretend League',
  at: 0,
  rates: { exalted: 1, chaos: 12, divine: 240 },
  prices: {},
  stacks: {
    at: 0,
    currency: 'divine',
    prices: { 'Orb of Alchemy': 0.002, 'Greater Iron Rune': 0.0125 }
  }
}
const search: TradeQuery = {
  status: { option: 'available' },
  stats: [],
  filters: { type_filters: { filters: {} } }
}
const asked = (ads: readonly number[], total: number, isUnread = false): CopiedWorth => {
  const range = listedRange(
    ads.map((amount) => ({ amount, currency: 'exalted', instant: true })),
    (one) => RATES[one] ?? null,
    { total, isBlind: isUnread, isUnread }
  )
  return { is: 'range', ...range!, total, at: 0, league: 'Pretend League', search }
}

/** `said`: what the person copied; `english`: the same item in English. */
function card(
  id: string,
  said: string,
  english: string,
  more: { worth?: CopiedWorth; gem?: CopiedGemPlace; missed?: readonly string[] } = {}
): CopiedItemCard {
  const { about, mods } = aboutItem(said, english)!
  const { worth, gem, missed = [] } = more
  const [own, head] = [headOfItem(said), headOfItem(english)]
  const price = priceOfStack(PRICES, english, 0)
  return {
    id: `any-${id}`,
    head: { ...head, ...(said !== english && { said: { name: own.name, base: own.base } }) },
    about: { ...about, ...(gem && { gem }) },
    text: english,
    missed,
    ...(price && { price }),
    ...(worth && { worth, asksWorth: true as const }),
    result: {
      ...CARD.result!,
      answer: 'cannot-tell',
      why: 'not-equipment',
      of: null,
      place: null,
      needs: [],
      reasons: mods,
      moreWorse: 0,
      missed,
      search: null
    }
  }
}

const TABLET = card('tablet', TABLETS.magic.pt, TABLETS.magic.en, {
  worth: asked([14, 15, 16, 18, 20, 22], 31)
})
const WAYSTONE = card('waystone', UNWORN_ITEMS.waystone.pt, UNWORN_ITEMS.waystone.en)
/** Cheap ones answer for it, and one of its lines has no translation. */
const UNREAD = card('waystone-unread', UNWORN_ITEMS.waystone.pt, UNWORN_ITEMS.waystone.en, {
  worth: asked([0.4, 0.4, 0.5, 0.5, 0.6, 0.6], 80, true),
  missed: ['Quantidade de itens encontrados no mapa aumentada em 25%']
})
const CURRENCY = card('currency', UNWORN_ITEMS.currency.en, UNWORN_ITEMS.currency.en)
const RUNE = card('rune', UNWORN_ITEMS.rune.en, UNWORN_ITEMS.rune.en)
const GEM = card('gem', UNWORN_ITEMS.supportGem.pt, UNWORN_ITEMS.supportGem.en, {
  gem: { is: 'in', skills: ['Essence Drain', 'Contagion'] }
})
const UNKNOWN = card('unknown', UNWORN_ITEMS.unknown.pt, UNWORN_ITEMS.unknown.en)

export const tablet = inApp({ isNew: true, card: TABLET })
export const waystone = inApp({ isNew: true, card: WAYSTONE })
export const waystoneUnread = inApp({ isNew: true, card: UNREAD })
export const waystoneUnreadEnglish = inApp({ isNew: true, card: UNREAD, language: 'en' })
export const currency = inApp({ isNew: true, card: CURRENCY })
export const rune = inApp({ isNew: true, card: RUNE })
export const gem = inApp({ isNew: true, card: GEM })
export const unknown = inApp({ isNew: true, card: UNKNOWN })

export const tabletOver = overTheGame(TABLET, 'dark')
export const waystoneOver = overTheGame(WAYSTONE, 'dark')
export const waystoneUnreadOver = overTheGame(UNREAD, 'dark')
export const currencyOver = overTheGame(CURRENCY, 'dark')
export const runeOver = overTheGame(RUNE, 'dark')
export const gemOver = overTheGame(GEM, 'dark')
export const unknownOver = overTheGame(UNKNOWN, 'dark')
