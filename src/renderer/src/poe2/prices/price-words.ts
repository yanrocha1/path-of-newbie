import { hourDigits } from '../i18n/hour-digits'
import type { CopiedItemCard } from '../../../../shared/poe2/copied-item'
import {
  LEAST_SAID,
  middleOf,
  shownAmount,
  type InCoin,
  type ItemPrice,
  type PriceCurrency
} from '../../../../shared/poe2/prices'
import {
  areSellersCounted,
  ENOUGH_FOR_GOOD,
  FEWEST_SELLERS,
  type Checked,
  type CopiedWorth,
  type Trust,
  reasonSaid,
  type NotCompared,
  type ReasonSaid
} from '../../../../shared/poe2/trade'
import type { AskingPrices } from '../../../../shared/poe2/copied-item'
import type { Paid } from '../../../../shared/poe2/shopping/paid-for'
import type { Poe2Texts, TextKey } from '../i18n/texts'

/** The game's own words, the same in both languages. */
const CURRENCY: Record<PriceCurrency, string> = {
  chaos: 'Chaos',
  exalted: 'Exalted',
  divine: 'Divine'
}

/** Of the site's short names, the three most used have the game's own word; any other is shown as it is. */
export const sayCurrency = (currency: string): string =>
  Object.entries(CURRENCY).find(([name]) => name === currency)?.[1] ?? currency

const sayAmount = (amount: number, { n }: Poe2Texts): string => n(shownAmount(amount), 2)

/** A single value, that is never exact. */
const sayAbout = (amount: number, unit: PriceCurrency, texts: Poe2Texts): string =>
  amount < LEAST_SAID
    ? texts.t('worthUnder', { least: texts.n(LEAST_SAID, 2), currency: CURRENCY[unit] })
    : `≈ ${sayAmount(amount, texts)} ${CURRENCY[unit]}`

/** The same value in the other coins, to look up and not to read first. */
export type OtherCoins = {
  readonly full: string
  /** Each range as one number, for where the whole does not fit. */
  readonly short: string
}

function sayOthers(
  also: readonly InCoin[] | undefined,
  say: (one: InCoin) => string,
  texts: Poe2Texts,
  /** Each is from so much up, so a round "about" would say less than it is. */
  isFrom = false
): OtherCoins | null {
  return also && also.length > 0
    ? {
        full: also.map(say).join(' · '),
        short: also
          .map((one) => (isFrom ? say(one) : sayAbout(middleOf(one), one.currency, texts)))
          .join(' · ')
      }
    : null
}

export type PriceWords = {
  /** The number, or why there is none. */
  readonly value: string
  readonly known: boolean
  /** Of one alone, also in a pile. */
  readonly others: OtherCoins | null
  /** When and where it was read; only of a number. */
  readonly about: string | null
  readonly warning: string | null
}

const isSameDay = (one: Date, other: Date): boolean => one.toDateString() === other.toDateString()

function whenOf(at: number, { l }: Poe2Texts, now: number): string {
  const read = new Date(at)
  const locale = l({ pt: 'pt-BR', en: 'en-US' })
  const time = { hour: hourDigits(locale), minute: '2-digit' } as const
  return isSameDay(read, new Date(now))
    ? read.toLocaleTimeString(locale, time)
    : read.toLocaleString(locale, { day: '2-digit', month: '2-digit', ...time })
}

export function sayPrice(price: ItemPrice, texts: Poe2Texts, now = Date.now()): PriceWords {
  const { t, n } = texts
  if (price.is !== 'price') {
    const value = t(price.is === 'old' ? 'priceOld' : 'priceUnknown')
    return { value, known: false, others: null, about: null, warning: null }
  }
  const { amount, currency, also, at, league, uncertain } = price
  const unit = CURRENCY[currency]
  const say = (value: number): string => sayAbout(value, currency, texts)
  const isPile = price.pile !== undefined && price.pile > 1
  const others = sayOthers(also, (one) => sayAbout(one.low, one.currency, texts), texts)
  const each = amount === null ? t('priceUnder', { currency: unit }) : say(amount)
  return {
    value:
      price.pile && price.pile > 1 && amount !== null
        ? t('pricePile', { value: each, total: say(amount * price.pile), n: n(price.pile) })
        : each,
    known: true,
    others:
      others && isPile
        ? {
            full: t('priceEach', { value: others.full }),
            short: t('priceEach', { value: others.short })
          }
        : others,
    about: t('priceAbout', { when: whenOf(at, texts, now), league }),
    warning: uncertain ? t('priceUncertain') : null
  }
}

/** The one value to show of an item: what others ask for one like it or, while that is not known, the
 *  price of all with its name, and why there is no better. */
export function valueToShow({ price, worth }: Pick<CopiedItemCard, 'price' | 'worth'>): {
  readonly worth?: CopiedWorth
  readonly price?: ItemPrice
} {
  if (!price || (worth && (worth.is === 'range' || price.is !== 'price'))) {
    return { ...(worth && { worth }) }
  }
  return { price, ...(worth && worth.is !== 'unasked' && { worth }) }
}

/** What to list it for, already chosen (`askingPrices`). The quick one never goes alone: it would be taken
 *  for what the item is worth. */
export function sayAskFor(
  { quick, patient, currency: unit }: AskingPrices,
  texts: Poe2Texts
): { readonly full: string; readonly short: string } {
  const { t } = texts
  const [soon, currency] = [sayAmount(quick, texts), CURRENCY[unit]]
  if (patient === null) {
    const one = t('worthAskFor', { value: `${soon} ${currency}` })
    return { full: one, short: one }
  }
  const both = { quick: soon, patient: sayAmount(patient, texts), currency }
  return { full: t('worthAskTwo', both), short: t('worthAskShort', both) }
}

/** When there is no price to say, how to go about it. */
export function sayHowToAsk(
  how: 'above' | 'high',
  worth: InCoin,
  texts: Poe2Texts
): { readonly full: string; readonly short: string } {
  const { t } = texts
  const value = `${sayAmount(worth.low, texts)} ${CURRENCY[worth.currency]}`
  return how === 'above'
    ? { full: t('worthAskAbove', { value }), short: t('worthAskAboveShort') }
    : { full: t('worthAskHigh'), short: t('worthAskHighShort') }
}

export const sayPaid = ({ amount, currency }: Paid, texts: Poe2Texts): string =>
  texts.t('worthPaid', { value: `${sayAmount(amount, texts)} ${sayCurrency(currency)}` })

const TRUST: Record<Trust, TextKey> = {
  high: 'trustHigh',
  medium: 'trustMedium',
  low: 'trustLow'
}
const WHY: Record<ReasonSaid, TextKey> = {
  'unknown-mod': 'whyUnknownMod',
  'few-sellers': 'whyFewNear',
  'odd-coin': 'whyOddCoin',
  'no-rate': 'whyNoRate',
  spread: 'whySpread',
  'old-ads': 'whyOldAds',
  'old-rates': 'whyOldRates',
  'one-below': 'whyOneBelow',
  'dear-rare': 'whyDearRare',
  'set-apart': 'whySetApart',
  'few-alike': 'whyFewAlike',
  'only-worse': 'whyOnlyWorse',
  'under-many': 'whyUnderMany',
  'not-same': 'whyNotSame',
  'some-spread': 'whySomeSpread',
  'many-near': 'whyManyNear',
  'older-app': 'whyOlderApp'
}
function sayWhy(
  { why, sellers, total, ofBase, ofPart }: Extract<CopiedWorth, { is: 'range' }>,
  { t, n }: Poe2Texts
): string {
  if ((ofBase || ofPart) && why === 'without-one') {
    return t(ofBase ? 'whyOfBase' : 'whyOfPart')
  }
  return why === 'few-sellers' && areSellersCounted(sellers, total)
    ? sellers === 1
      ? t('whyOneSeller')
      : t('whyFewSellers', { n: n(sellers) })
    : t(WHY[reasonSaid(why, total)], { n: n(ENOUGH_FOR_GOOD) })
}

const APART: Record<Exclude<NotCompared['is'], 'line' | 'skill'>, TextKey> = {
  fractured: 'apartFractured',
  corrupted: 'apartCorrupted',
  mirrored: 'apartMirrored',
  sanctified: 'apartSanctified',
  sockets: 'apartSockets'
}
const MOST_LACKS_SAID = 2

/** Where the value came from: how much of the item those it was read from have, what they do not, and what
 *  the ones most like it ask. Nothing of what an older version kept. */
export function sayLikeness(worth: CopiedWorth, texts: Poe2Texts): readonly string[] {
  if (worth.is !== 'range') {
    return []
  }
  const { t, n } = texts
  const { alike, lacks = [], closest, currency } = worth
  const names = lacks.map((one) =>
    one.is === 'line' || one.is === 'skill' ? one.text : t(APART[one.is])
  )
  const first = names.slice(0, MOST_LACKS_SAID).join(', ')
  const more = names.length - MOST_LACKS_SAID
  const has = more > 0 ? t('alikeMore', { what: first, n: n(more) }) : first
  const said = [
    ...(alike ? [t('alikeLines', { in: n(alike.in), of: n(alike.of) })] : []),
    ...(has ? [t('alikeLacks', { what: has })] : [])
  ].join(' · ')
  return [
    ...(said ? [said] : []),
    ...(closest
      ? [
          t('alikeClosest', {
            low: sayAmount(closest.low, texts),
            high: `${sayAmount(closest.high, texts)} ${CURRENCY[currency]}`
          })
        ]
      : [])
  ]
}

const CHANGE: Record<Checked['change'], TextKey> = {
  found: 'changeFound',
  base: 'changeBase',
  surer: 'changeSurer',
  'less-sure': 'changeLessSure',
  higher: 'changeHigher',
  lower: 'changeLower',
  same: 'changeSame',
  nothing: 'changeNothing'
}
/** Only what it changed: how it was looked for is of no use to who plays. */
export const sayChecked = ({ change }: Checked, { t }: Poe2Texts): string => t(CHANGE[change])

/** The minute after it, when it surely may be asked again. */
const minuteAfter = (until: number, texts: Poe2Texts, now: number): string =>
  whenOf(Math.ceil(until / MINUTE) * MINUTE, texts, now)
export const sayCheckedLater = (until: number, texts: Poe2Texts, now = Date.now()): string =>
  texts.t('checkLater', { when: minuteAfter(until, texts, now) })

const MINUTE = 60_000

function sayRange(
  { low, high }: { readonly low: number; readonly high: number },
  unit: PriceCurrency,
  texts: Poe2Texts
): string {
  const { t } = texts
  const currency = CURRENCY[unit]
  const say = (amount: number): string => sayAmount(amount, texts)
  if (high < LEAST_SAID) {
    return t('worthUnder', { least: say(LEAST_SAID), currency })
  }
  if (low < LEAST_SAID) {
    return t('worthUpTo', { high: say(high), currency })
  }
  const said = { low: say(low), high: say(high), currency }
  return t(said.low === said.high ? 'worthOne' : 'worthRange', said)
}

/** Only worse ones came. */
const sayFrom: typeof sayRange = ({ low }, unit, texts) =>
  low < LEAST_SAID
    ? sayRange({ low, high: low }, unit, texts)
    : texts.t('worthFrom', { low: sayAmount(low, texts), currency: CURRENCY[unit] })

export type WorthWords = {
  /** What the number is of. */
  readonly title: TextKey
  readonly value: string
  /** What the number is of, when it is not of one just like it. */
  readonly of: string | null
  /** A number, and not why there is none. */
  readonly known: boolean
  readonly others: OtherCoins | null
  /** How far to trust the number, and not at all when `isWeak`. */
  readonly trust: string | null
  readonly isWeak: boolean
  /** Why, and when it was seen. */
  readonly why: string | null
  readonly seen: string | null
  readonly about: string | null
}

/** The words of what the trade site says of an item, for any window that shows it. */
export function sayWorth(worth: CopiedWorth, texts: Poe2Texts, now = Date.now()): WorthWords {
  const { t, n } = texts
  const without = (value: string): WorthWords => ({
    title: 'worthTitle',
    value,
    of: null,
    known: false,
    others: null,
    trust: null,
    isWeak: false,
    why: null,
    seen: null,
    about: null
  })
  const after = (until: number): string => minuteAfter(until, texts, now)
  switch (worth.is) {
    case 'range': {
      const { total, trust, also, at, atLeast, ofBase } = worth
      const say = atLeast ? sayFrom : sayRange
      const why = sayWhy(worth, texts)
      return {
        title: atLeast ? 'worthTitle' : 'worthLike',
        value: say(worth, worth.currency, texts),
        of: ofBase ? t('worthOfBase') : null,
        known: true,
        others: sayOthers(also, (one) => say(one, one.currency, texts), texts, atLeast),
        trust: t(TRUST[trust]),
        isWeak: trust === 'low',
        why,
        seen: t('trustWhen', { why, when: whenOf(at, texts, now) }),
        about: t(total < FEWEST_SELLERS ? 'worthFew' : 'worthAbout', { n: n(total) })
      }
    }
    case 'looking':
      return without(t('worthLooking'))
    case 'queued':
      return without(t('worthQueued'))
    case 'no-price':
      return without(t('worthNoPrice'))
    case 'none':
      return without(t('worthNone'))
    case 'bound':
      return without(t('worthBound'))
    case 'exchange':
      return without(t('worthExchange'))
    case 'unasked':
      return without(t('worthUnasked'))
    case 'identify':
      return without(t('worthIdentify'))
    case 'wait':
      return without(t('worthWait', { when: after(worth.until) }))
    case 'stopped':
      return without(t('worthStopped', { when: after(worth.until) }))
    case 'league':
      return without(t('worthLeague'))
    case 'failed':
      return without(t('worthFailed'))
  }
}

/** Of what `valueToShow` gives, the other coins. */
export function otherCoins(
  card: Pick<CopiedItemCard, 'price' | 'worth'>,
  texts: Poe2Texts
): OtherCoins | null {
  const { worth, price } = valueToShow(card)
  return price ? sayPrice(price, texts).others : worth ? sayWorth(worth, texts).others : null
}

/** Only a number, and of one alone: the card has the rest. */
export function shortValue(
  card: Pick<CopiedItemCard, 'head' | 'price' | 'worth'>,
  texts: Poe2Texts
): string | null {
  const { worth, price } = valueToShow(card)
  if (worth && !price) {
    const { known, value, of, trust, isWeak } = sayWorth(worth, texts)
    return known
      ? texts.t('worthShort', { value: [value, of, isWeak && trust].filter(Boolean).join(' · ') })
      : null
  }
  const value = price?.is === 'price' ? sayPrice({ ...price, pile: 1 }, texts).value : null
  return value && card.head.rarity === 'unique' ? texts.t('priceOfNameShort', { value }) : value
}
