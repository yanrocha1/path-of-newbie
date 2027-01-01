import { isClassNameId } from '../class-names'
import { SWAP_WORSE_IDS } from '../swap/swap-worse'
import type { CopiedWorth } from '../trade/copied-worth'
import { CURRENT_TRADE_LEAGUE } from '../trade/trade-link'
import {
  fields,
  listOf,
  oneOf,
  wholeOrNull,
  words,
  wordsOrNull,
  type Fields
} from '../windows/fields'
import {
  POE2_COPIED_ITEM_CHANNELS,
  type CopiedItemCard,
  type CopiedReason,
  type CopiedResult,
  type CopiedServes
} from './copied-item'
import { aboutItem, headShown, type CopiedAbout } from './about-item'
import { POE2_COPIED_LIST_CHANNELS } from './copied-list'
import { GIVEN } from './item-gives'
import { ITEM_TYPES } from './item-types'
import type { ItemWording } from './item-wording'
import { headOfItem, LONGEST_COPY, sameItem } from './item-text'
import {
  isAmount,
  isNumber,
  isObject,
  isOrNull,
  isWords,
  readPrice,
  readRange,
  type Price,
  type Range
} from './read-worth'

export const MOST_VALUES = 10

/** An item that had a value or serves another build of the person, as its card was. What only told of that moment stays out: why there was
 *  no better value, and what was kept as worn. */
export type LastValue = {
  readonly card: Omit<
    CopiedItemCard,
    | 'kept'
    | 'teach'
    | 'soon'
    | 'among'
    | 'asksWorth'
    | 'closer'
    | 'adjusted'
    | 'forSale'
    | 'price'
    | 'worth'
  > & {
    readonly price?: Price
    readonly worth?: Range
  }
  /** When the value is of, by the clock of this PC; without one, when the item was tried. */
  readonly at: number
  readonly league: string
}

export type LastValuesState = {
  /** The latest first. */
  readonly values: readonly LastValue[]
  /** The one the person asked to look for again. Not `busy`, it is why no new value came; `worth` is
   *  null when not even that is known. */
  readonly again: {
    readonly id: string
    readonly busy: boolean
    readonly worth: CopiedWorth | null
  } | null
}

export const POE2_LAST_VALUES_CHANNELS = {
  get: 'poe2LastValues:get',
  searchAgain: 'poe2LastValues:searchAgain',
  changed: 'poe2LastValues:changed'
} as const

const { wanted: _wanted, changed: _shown, ...ASKED } = POE2_COPIED_ITEM_CHANNELS

const { changed: _ordered, ...OF_LIST } = POE2_COPIED_LIST_CHANNELS

/** What the app's window may ask of the item, of its value and of the list of the copied ones. */
export const POE2_COPIED_ITEM_REQUESTS: readonly string[] = [
  ...Object.values(ASKED),
  POE2_LAST_VALUES_CHANNELS.get,
  POE2_LAST_VALUES_CHANNELS.searchAgain,
  ...Object.values(OF_LIST)
]

export type Poe2LastValuesApi = {
  get: () => Promise<LastValuesState>
  /** Looks on the trade site for one of them once more. Only a press does it. */
  searchAgain: (id: string) => Promise<void>
  onChanged: (callback: (state: LastValuesState) => void) => () => void
}

export const NO_VALUES: LastValuesState = { values: [], again: null }

function valued(card: CopiedItemCard, now: number): LastValue | null {
  const { price, worth, about, ...all } = card
  // Where a gem goes is of the build of that moment.
  const { gem: _then, ...what } = about ?? {}
  const {
    kept: _kept,
    teach: _teach,
    soon: _soon,
    among: _among,
    asksWorth: _asks,
    closer: _closer,
    // The list keeps the app's own value.
    adjusted: _adjusted,
    forSale: _forSale,
    paid: _paid,
    ...whole
  } = all
  const rest = { ...whole, ...(about && { about: what as CopiedAbout }) }
  const known = price?.is === 'price' ? { price } : {}
  if (worth?.is === 'range') {
    return { card: { ...rest, ...known, worth }, at: worth.at, league: worth.league }
  }
  if (price?.is === 'price') {
    return { card: { ...rest, price }, at: now, league: price.league }
  }
  return card.serves ? { card: rest, at: now, league: CURRENT_TRADE_LEAGUE } : null
}

/** The list with what the card says now; the very same list when that changes nothing. Its order is
 *  that of the copies, never of the clock, which the person may change. */
export function withValueOf(
  values: readonly LastValue[],
  card: CopiedItemCard,
  now: number
): readonly LastValue[] {
  const old = values.find((one) => one.card.id === card.id)
  if (old) {
    // While it is measured again, and once it is worn, the answer it had still counts.
    const { result, serves } = card.kept || !card.result ? old.card : card
    const found = card.worth?.is === 'range' ? card.worth : undefined
    // A copy is looked for once; a later one was asked for by the person, as a closer look is.
    const isCloser = found?.checked !== undefined && found.at > (old.card.worth?.at ?? 0)
    const worth = isCloser ? found : (old.card.worth ?? found)
    if (result === old.card.result && worth === old.card.worth && serves === old.card.serves) {
      return values
    }
    const { serves: _before, ...before } = old.card
    const next: LastValue = {
      ...old,
      ...(worth && worth !== old.card.worth && { at: worth.at, league: worth.league }),
      card: { ...before, result, ...(serves && { serves }), ...(worth && { worth }) }
    }
    return values.map((one) => (one === old ? next : one))
  }
  const next = valued(card, now)
  if (!next) {
    return values
  }
  const before = values.find((one) => sameItem(one.card.text, card.text))
  // What others asked for one like it says more than the average of its name.
  if (before?.card.worth && !next.card.worth && before.league === next.league) {
    const { serves } = next.card
    const both = serves && { ...before, card: { ...before.card, serves } }
    return both ? values.map((one) => (one === before ? both : one)) : values
  }
  return [next, ...values.filter((one) => one !== before)].slice(0, MOST_VALUES)
}

const isWordList = (raw: unknown): boolean => Array.isArray(raw) && raw.every(isWords)
const isIn = (all: readonly string[], raw: unknown): boolean => isWords(raw) && all.includes(raw)

const NEEDS = ['str', 'dex', 'int', 'spirit']

const isWritten = (raw: unknown): boolean =>
  isObject(raw) && isNumber(raw.from) && isOrNull(isNumber, raw.to)

function isReason(raw: unknown): raw is CopiedReason {
  if (!isObject(raw)) {
    return false
  }
  switch (raw.is) {
    case 'number':
      return isIn(SWAP_WORSE_IDS, raw.what) && isNumber(raw.before) && isNumber(raw.after)
    case 'lack':
      return isIn(NEEDS, raw.what) && isNumber(raw.missing)
    case 'mend':
      return isIn(NEEDS, raw.what) && isNumber(raw.missing) && isNumber(raw.left)
    case 'level':
      return isNumber(raw.asks) && isOrNull(isNumber, raw.has)
    case 'game':
      return true
    case 'mod':
      return isWords(raw.line) && isOrNull(isNumber, raw.tier)
    case 'gives':
      return (
        isIn(GIVEN, raw.what) &&
        isOrNull(isNumber, raw.amount) &&
        isOrNull(isNumber, raw.goal) &&
        (raw.written === undefined || (Array.isArray(raw.written) && raw.written.every(isWritten)))
      )
    default:
      return false
  }
}
const areReasons = (raw: unknown): boolean => Array.isArray(raw) && raw.every(isReason)

const isPlace = (raw: unknown): boolean =>
  isObject(raw) &&
  isWords(raw.slot) &&
  isOrNull(isWords, raw.out) &&
  (raw.outToo === undefined || isOrNull(isWords, raw.outToo)) &&
  (raw.emptyHand === undefined || raw.emptyHand === true) &&
  isOrNull(isWords, raw.skill)

const ANSWERS: Readonly<Record<CopiedResult['answer'], true>> = {
  better: true,
  'better-later': true,
  'with-runes': true,
  'trade-off': true,
  'not-better': true,
  same: true,
  'other-build': true,
  'cannot-tell': true,
  'not-measured': true,
  alone: true
}
const isAnswer = (raw: Fields): boolean =>
  isIn(Object.keys(ANSWERS), raw.answer) &&
  areReasons(raw.needs) &&
  areReasons(raw.reasons) &&
  isAmount(raw.moreWorse)

const isAlone = (raw: unknown): boolean =>
  isObject(raw) && isOrNull(isWords, raw.goal) && isWordList(raw.lacks)

/** Null when it is not whole: the value is still shown. */
const readResult = (raw: unknown): CopiedResult | null =>
  isObject(raw) &&
  isAnswer(raw) &&
  (raw.answer === 'alone' ? isAlone(raw.alone) : raw.alone === null) &&
  isOrNull(isWords, raw.why) &&
  isOrNull(isObject, raw.of) &&
  isOrNull(isPlace, raw.place) &&
  isOrNull((also) => isObject(also) && isAnswer(also) && isPlace(also.place), raw.also) &&
  isOrNull(isObject, raw.sale) &&
  isOrNull(isObject, raw.search) &&
  [raw.withRunes, raw.again, raw.missed].every(isWordList)
    ? (raw as unknown as CopiedResult)
    : null

const MOST_PERCENT = 100_000

function readServes(raw: unknown): CopiedServes | null {
  if (!isObject(raw) || !isOrNull(isClassNameId, raw.className)) {
    return null
  }
  const { gain } = raw
  const what = isObject(gain) ? oneOf(['damage', 'effectiveLife'], gain.what) : null
  const percent = isObject(gain) ? wholeOrNull(gain.percent, MOST_PERCENT) : null
  return {
    className: raw.className as CopiedServes['className'],
    isAnother: raw.isAnother === true,
    gain: what && percent !== null ? { what, percent } : null,
    // Damaged, it says less of the person, never more.
    ready: raw.ready !== false
  }
}

const LONGEST_NAME = 200
const MOST_LINES_WORDED = 60
const LONGEST_ID = 80

function readSaid(raw: unknown): LastValue['card']['head']['said'] {
  return isObject(raw)
    ? { name: wordsOrNull(raw.name, LONGEST_NAME), base: wordsOrNull(raw.base, LONGEST_NAME) }
    : undefined
}

/** What an older version kept says nothing of it, and then its text in English does. */
function readAbout(raw: unknown, text: string): CopiedAbout | null {
  const type = isObject(raw) ? oneOf(ITEM_TYPES, raw.type) : null
  return isObject(raw) && type
    ? {
        type,
        line: wordsOrNull(raw.line, LONGEST_NAME),
        ...(raw.unidentified === true && { unidentified: true as const }),
        ...(raw.hidden === true && { hidden: true as const })
      }
    : (aboutItem(text, text)?.about ?? null)
}

/** Older versions also counted who has to be met, and their bait: such a value may be far too low. */
const isOfBait = ({ search }: Range): boolean => search.status?.option !== 'securable'

const isWording = (raw: unknown): raw is ItemWording =>
  isObject(raw) &&
  Object.keys(raw).length <= MOST_LINES_WORDED &&
  Object.values(raw).every((one) => isWords(one) && one.length <= LONGEST_NAME * 4)

function readValue(raw: unknown): LastValue | null {
  if (!isObject(raw) || !isObject(raw.card) || !isNumber(raw.at)) {
    return null
  }
  const { id, text, head, missed, wording } = raw.card
  const price = readPrice(raw.card.price)
  const kept = readRange(raw.card.worth)
  const worth = kept && isOfBait(kept) ? null : kept
  const serves = readServes(raw.card.serves)
  const league = worth?.league ?? price?.league ?? (serves && wordsOrNull(raw.league, LONGEST_NAME))
  if (!isWords(text) || text.length > LONGEST_COPY || !league) {
    return null
  }
  const said = readSaid(isObject(head) ? head.said : null)
  const about = readAbout(raw.card.about, text)
  return isWords(id) && id !== '' && id.length <= LONGEST_ID
    ? {
        card: {
          id,
          // The text says it all again, so nothing here depends on how an older version kept it.
          head: headShown({ ...headOfItem(text), ...(said && { said }) }, about ?? undefined),
          ...(about && { about }),
          text,
          missed: listOf(missed, 40, (one) => words(one, LONGEST_NAME) || null),
          ...(isWording(wording) && { wording }),
          ...(price && { price }),
          ...(worth && { worth }),
          ...(serves && { serves }),
          result: readResult(raw.card.result)
        },
        at: raw.at,
        league
      }
    : null
}

/** What is damaged or of another version is left out, and the rest stays. */
export function readLastValues(raw: unknown): readonly LastValue[] {
  try {
    const read = listOf(fields(raw, 'values').values, MOST_VALUES, readValue)
    return read.filter((one, at) => read.findIndex(({ card }) => card.id === one.card.id) === at)
  } catch {
    return []
  }
}
