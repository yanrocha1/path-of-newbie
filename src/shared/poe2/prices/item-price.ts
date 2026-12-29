import { CURRENT_TRADE_LEAGUE } from '../trade/trade-link'
import { inCoins, type InCoin } from './coins'
import { PRICE_CURRENCIES, priceKey, type PriceCurrency, type PriceList } from './price-file'

export const OLDEST_PRICE_MS = 48 * 60 * 60_000

/** `off`: the app has no prices to speak of, so nothing about them is said. `old`: it has, and they are
 *  too old to show. */
export type Prices = { readonly is: 'off' | 'old' } | ({ readonly is: 'ready' } & PriceList)

export type ItemPrice =
  | { readonly is: 'old' | 'unknown' }
  | {
      readonly is: 'price'
      /** In the main coin. Null only of one kept by an older version: less than one of it. */
      readonly amount: number | null
      readonly currency: PriceCurrency
      /** The same in the other coins, when the file has the rates. */
      readonly also?: readonly InCoin[]
      readonly uncertain: boolean
      readonly at: number
      readonly league: string
      /** Of what comes in piles, how many were copied together; `amount` is of one. */
      readonly pile?: number
    }

const sameLeague = (one: string, other: string): boolean =>
  one.trim().toLowerCase() === other.trim().toLowerCase()

/** What may be shown now. A time ahead of this PC's clock by more than that is as wrong as an old one. */
export function pricesNow(list: PriceList | null, now: number): Prices {
  if (!list || !sameLeague(list.league, CURRENT_TRADE_LEAGUE)) {
    return { is: 'off' }
  }
  return Math.abs(now - list.at) > OLDEST_PRICE_MS ? { is: 'old' } : { is: 'ready', ...list }
}

/** In each coin. Without the rates, as listed. */
function said(
  value: number,
  currency: PriceCurrency,
  rates: PriceList['rates']
): Pick<Extract<ItemPrice, { is: 'price' }>, 'amount' | 'currency' | 'also'> {
  const worth = rates && value * rates[currency]
  const coins = worth && inCoins({ low: worth, high: worth }, rates)
  if (!coins) {
    return { amount: value, currency }
  }
  const { low, currency: main, also } = coins
  return { amount: low, currency: main, ...(also && { also }) }
}

/** Null when there is nothing to say. Both names in English, as the game writes them. */
export function priceOfUnique(prices: Prices, name: string, base: string): ItemPrice | null {
  if (prices.is !== 'ready') {
    return prices.is === 'old' ? { is: 'old' } : null
  }
  const key = priceKey(name, base)
  const listed = Object.hasOwn(prices.prices, key) ? prices.prices[key] : null
  if (!listed) {
    return { is: 'unknown' }
  }
  const { at, league, rates } = prices
  const { value, currency, uncertain } = listed
  return { is: 'price', ...said(value, currency, rates), uncertain, at, league }
}

/** One of a coin is one of it, whatever the file rounded its price to. */
const COINS: Readonly<Record<string, PriceCurrency>> = {
  'Chaos Orb': 'chaos',
  'Exalted Orb': 'exalted',
  'Divine Orb': 'divine'
}

/** The names the file may have for it, by its text in English. */
export const stackNames = (text: string): readonly string[] => {
  const lines = text.split(/\r?\n/).map((line) => line.trim())
  const at = lines.findIndex((line) => line.startsWith('Rarity:'))
  const name = lines[at + 1] ?? ''
  const level = lines.map((line) => /^Level: (\d+)/.exec(line)?.[1]).find(Boolean)
  return at === -1 ? [] : [...(level ? [`${name} (Level ${level})`] : []), name]
}

/** The price of one of what comes in piles, by the text the game copies in English. Null for anything
 *  else, and while the file says nothing of piles. */
export function priceOfStack(prices: Prices, text: string, now: number): ItemPrice | null {
  const pile = Number(/^Stack Size: ([\d.,]+)\//m.exec(text)?.[1]?.replace(/[.,]/g, '') ?? 1)
  const price = priceOfPile(prices, stackNames(text), now)
  return price?.is === 'price' && pile > 1 ? { ...price, pile } : price
}

/** The same by its name: the first of these the file has. */
export function priceOfPile(
  prices: Prices,
  names: readonly string[],
  now: number
): ItemPrice | null {
  if (prices.is !== 'ready' || !prices.stacks) {
    return null
  }
  const { stacks, rates, league } = prices
  const isCoin = (one: string): boolean => rates !== null && Object.hasOwn(COINS, one)
  const name = names.find((one) => Object.hasOwn(stacks.prices, one) || isCoin(one))
  if (!name) {
    return null
  }
  if (Math.abs(now - stacks.at) > OLDEST_PRICE_MS) {
    return { is: 'old' }
  }
  const coin = isCoin(name) ? COINS[name]! : null
  return {
    is: 'price',
    ...(coin ? said(1, coin, rates) : said(stacks.prices[name]!, stacks.currency, rates)),
    uncertain: false,
    at: stacks.at,
    league
  }
}

/** What one is worth, by its name and in the currency of the piles, only to compare them. Null without
 *  a price of now. */
export function worthOfPile(prices: Prices, name: string, now: number): number | null {
  if (prices.is !== 'ready' || !prices.stacks) {
    return null
  }
  const { stacks, rates, at } = prices
  const isNow = (read: number): boolean => Math.abs(now - read) <= OLDEST_PRICE_MS
  if (rates && Object.hasOwn(COINS, name)) {
    return isNow(at) ? rates[COINS[name]!] / rates[stacks.currency] : null
  }
  return isNow(stacks.at) && Object.hasOwn(stacks.prices, name) ? stacks.prices[name]! : null
}

/** The site's short names of what people also ask for. */
export const SHORT_NAMES: Readonly<Record<string, string>> = {
  transmute: 'Orb of Transmutation',
  aug: 'Orb of Augmentation',
  alch: 'Orb of Alchemy',
  regal: 'Regal Orb',
  vaal: 'Vaal Orb',
  annul: 'Orb of Annulment',
  chance: 'Orb of Chance',
  mirror: 'Mirror of Kalandra'
}

/** What one of a currency is worth in exalted today, by the site's short name. */
export function inExalted(prices: Prices, currency: string): number | null {
  if (currency === 'exalted') {
    return 1
  }
  if (prices.is !== 'ready' || !prices.rates) {
    return null
  }
  const { rates, stacks } = prices
  const own = PRICE_CURRENCIES.find((one) => one === currency)
  if (own) {
    return rates[own] / rates.exalted
  }
  const name = Object.hasOwn(SHORT_NAMES, currency) ? SHORT_NAMES[currency]! : ''
  const value = stacks && Object.hasOwn(stacks.prices, name) ? stacks.prices[name]! : null
  return stacks && value !== null ? (value * rates[stacks.currency]) / rates.exalted : null
}

/** Less than this of a coin is not worth a number. */
export const LEAST_SAID = 0.01

/** From here up it is said as one, and not as 0.95. */
const NEARLY_ONE = 0.95

/** The amount as the person sees it, with at most two digits that count. What is said of an amount goes
 *  by this one, or it would contradict the number beside it. */
export function shownAmount(amount: number): number {
  if (amount >= 10) {
    return Number(amount.toPrecision(2))
  }
  const parts = amount >= NEARLY_ONE ? 10 : 100
  return Math.round(amount * parts) / parts
}

/** What comes in piles of which one is worth an exalted or more, by name; the coins themselves always.
 *  With it, for a gem, the least level that is. */
export function worthOne(prices: Prices): ReadonlyMap<string, number | null> {
  const { stacks, rates } = prices.is === 'ready' ? prices : { stacks: undefined, rates: null }
  const one = rates && stacks ? rates[stacks.currency] / rates.exalted : 0
  const worth = new Map<string, number | null>(Object.keys(COINS).map((name) => [name, null]))
  for (const [said, value] of Object.entries(stacks?.prices ?? {})) {
    const [, name = said, level] = /^(.*) \(Level (\d+)\)$/.exec(said) ?? []
    if (value * one >= 1) {
      worth.set(name, level ? Math.min(Number(level), worth.get(name) ?? Infinity) : null)
    }
  }
  return worth
}
