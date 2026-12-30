// The value of an item, as this version or an older one kept it.
import { PRICE_CURRENCIES, type InCoin, type ItemPrice } from '../prices'
import type { CopiedWorth } from '../trade/copied-worth'
import { APART, type NotCompared } from '../trade/not-compared'
import type { TradeQuery } from '../trade/trade-link'
import { FEWEST_SELLERS, TRUST_REASONS, TRUSTS, type Trusted } from '../trade/trust'
import { oneOf, type Fields } from '../windows/fields'

/** The site is read this far. */
const MOST_ADS = 10

export type Range = Extract<CopiedWorth, { is: 'range' }>
export type Price = Extract<ItemPrice, { is: 'price' }>

export const isNumber = (raw: unknown): raw is number =>
  typeof raw === 'number' && Number.isFinite(raw)
export const isAmount = (raw: unknown): raw is number => isNumber(raw) && raw >= 0
export const isObject = (raw: unknown): raw is Fields =>
  typeof raw === 'object' && raw !== null && !Array.isArray(raw)
export const isOrNull = (is: (raw: unknown) => boolean, raw: unknown): boolean =>
  raw === null || is(raw)
export const isWords = (raw: unknown): raw is string => typeof raw === 'string'

const readEnds = (raw: unknown): { low: number; high: number } | null =>
  isObject(raw) && isAmount(raw.low) && isAmount(raw.high) ? { low: raw.low, high: raw.high } : null

/** Older versions kept only exalted beside the main coin, under its own name. */
function readAlso(raw: Fields): { also?: readonly InCoin[] } {
  const kept: readonly unknown[] = Array.isArray(raw.also)
    ? raw.also
    : isObject(raw.exalted)
      ? [{ ...raw.exalted, currency: 'exalted' }]
      : []
  const also = kept.slice(0, PRICE_CURRENCIES.length - 1).flatMap((one) => {
    const ends = readEnds(one)
    const currency = isObject(one) ? oneOf(PRICE_CURRENCIES, one.currency) : null
    return ends && currency && currency !== raw.currency ? [{ ...ends, currency }] : []
  })
  return also.length > 0 ? { also } : {}
}

/** Null when it is not whole. */
export function readPrice(raw: unknown): Price | null {
  if (!isObject(raw) || raw.is !== 'price') {
    return null
  }
  const { amount, at, league, uncertain, pile } = raw
  const currency = oneOf(PRICE_CURRENCIES, raw.currency)
  return currency && isOrNull(isAmount, amount) && isNumber(at) && isWords(league)
    ? {
        is: 'price',
        amount: amount as number | null,
        currency,
        uncertain: uncertain === true,
        at,
        league,
        ...readAlso(raw),
        ...(isAmount(pile) && { pile })
      }
    : null
}

/** Older versions only said when it was not to be trusted, and never why. */
function readTrust(raw: Fields, total: number): Trusted & { sellers: number } {
  const [trust, why] = [oneOf(TRUSTS, raw.trust), oneOf(TRUST_REASONS, raw.why)]
  const sellers = isAmount(raw.sellers) ? raw.sellers : Math.min(total, MOST_ADS)
  if (trust && why) {
    return { trust, why, sellers }
  }
  if (raw.few === true || total < FEWEST_SELLERS) {
    return { trust: 'low', why: 'few-sellers', sellers }
  }
  return raw.weak === true
    ? { trust: 'low', why: 'spread', sellers }
    : { trust: 'medium', why: 'older-app', sellers }
}

function readSale(raw: unknown): Pick<Range, 'sale'> {
  return isObject(raw) && isAmount(raw.quick) && isAmount(raw.patient)
    ? { sale: { quick: raw.quick, patient: raw.patient } }
    : {}
}

const MOST_LACKS = 20
function readLikeness(raw: Fields): Pick<Range, 'alike' | 'lacks' | 'closest'> {
  const { alike, lacks } = raw
  const closest = readEnds(raw.closest)
  const currency = isObject(raw.closest) ? oneOf(PRICE_CURRENCIES, raw.closest.currency) : null
  const read = (Array.isArray(lacks) ? lacks.slice(0, MOST_LACKS) : []).flatMap(
    (one: unknown): readonly NotCompared[] => {
      if (!isObject(one)) {
        return []
      }
      const state = oneOf(APART, one.is)
      const said = oneOf(['line', 'skill'] as const, one.is)
      return state
        ? [{ is: state }]
        : said && isWords(one.text)
          ? [{ is: said, text: one.text }]
          : []
    }
  )
  return {
    ...(isObject(alike) &&
      isAmount(alike.in) &&
      isAmount(alike.of) && { alike: { in: alike.in, of: alike.of } }),
    ...(read.length > 0 && { lacks: read }),
    ...(closest && { closest: { ...closest, ...(currency && { currency }) } })
  }
}

export function readRange(raw: unknown): Range | null {
  const ends = readEnds(raw)
  if (!ends || !isObject(raw) || raw.is !== 'range') {
    return null
  }
  const { total, at, league, search } = raw
  const currency = oneOf(PRICE_CURRENCIES, raw.currency)
  return currency && isAmount(total) && isNumber(at) && isWords(league) && isObject(search)
    ? {
        is: 'range',
        ...ends,
        currency,
        ...readAlso(raw),
        ...readTrust(raw, total),
        ...readSale(raw.sale),
        ...readLikeness(raw),
        ...(raw.atLeast === true && { atLeast: true as const }),
        ...(raw.atMost === true && { atMost: true as const }),
        ...(raw.ofWorse === true && { ofWorse: true as const }),
        ...(raw.glut === true && { glut: true as const }),
        ...(raw.ofBase === true && { ofBase: true as const }),
        ...(raw.ofPart === true && { ofPart: true as const }),
        total,
        at,
        league,
        search: search as unknown as TradeQuery
      }
    : null
}
