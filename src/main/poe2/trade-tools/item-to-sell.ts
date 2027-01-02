import {
  isItemText,
  isNotWorn,
  isPortugueseItem,
  isUnidentified,
  itemAlone,
  LONGEST_COPY,
  saleAdvice
} from '../../../shared/poe2/copied-item'
import { isBoundItem, isExchanged, typeOfItem } from '../../../shared/poe2/copied-item/item-types'
import { shownAmount, stackNames, type ItemPrice } from '../../../shared/poe2/prices'
import {
  reasonSaid,
  whyFrom,
  type CopiedWorth,
  type NotCompared,
  type ReasonSaid,
  type Trust
} from '../../../shared/poe2/trade'
import type { TradeValueDesk } from '../trade-value/trade-value-desk'
import type { NotAnswered } from '../trade-value/trade-turns'
import { MOST_WAIT_MS, type AskingForAi } from './asking-for-ai'
import { WrongAsk } from './read-wanted'
import { toldPile } from './told-pile'
import { toldShare } from './told-share'

/** The best is only good: no price that others ask says for sure what one sells for. */
const TRUST: Readonly<Record<Trust, string>> = { high: 'good', medium: 'medium', low: 'low' }
/** The same reasons the player reads in the card. */
const WHY: Readonly<Record<ReasonSaid, string>> = {
  'unknown-mod': 'one of its lines cannot be compared, so it may be worth more',
  'few-sellers': 'few sellers ask about the same',
  'odd-coin': 'the cheapest ask in a coin few people use, a sign of made-up prices',
  'no-rate': 'the rate of one of the coins is not known',
  spread: 'the prices are far apart',
  'old-ads': 'most of them have been there for days without selling, so what sells is below',
  'old-rates': 'the rates of the coins are of yesterday',
  'one-below': 'somebody asks far less, and nobody can tell why',
  'dear-rare': 'it is a dear rare, and no two are alike',
  'curve-apart': 'other pieces with about the same main number ask far more or far less than these',
  'set-apart': 'it has something that no search can compare, so it may be worth more',
  'near-best':
    'its energy shield is high for this piece, and the ones found ask too little for that',
  'few-alike': 'few like it are for sale',
  'only-worse': 'all that came are worse than it',
  'one-search': 'the second search, which may raise it, was not made',
  'under-many': 'fewer than a hundred like it are for sale',
  'not-same': 'those for sale are like it, but not quite the same',
  'some-spread': 'the prices vary a little',
  'many-near': 'many sellers ask about the same',
  'older-app': 'it was seen by an older version of the app'
}

const RULE =
  'Never tell them to list it for less than the lowest number here. Say it is what others ask, not what it sells for. Never promise that it sells, nor say that it is the right value.'

const APART: Readonly<Record<Exclude<NotCompared['is'], 'line' | 'skill'>, string>> = {
  fractured: 'a fractured line',
  corrupted: 'being corrupted',
  mirrored: 'being mirrored',
  sanctified: 'being sanctified',
  sockets: 'an extra socket'
}
const MOST_LACKS = 6

const lacksIn = (lacks: readonly NotCompared[]): string =>
  lacks
    .slice(0, MOST_LACKS)
    .map((one) => (one.is === 'line' || one.is === 'skill' ? `"${one.text}"` : APART[one.is]))
    .join(', ')

function toldLikeness({
  alike,
  lacks = [],
  closest,
  currency
}: Extract<CopiedWorth, { is: 'range' }>): string {
  return [
    alike ? ` Those are like it in ${alike.in} of its ${alike.of} lines.` : '',
    lacks.length > 0
      ? ` Of what it has, this was not compared or is missing in them: ${lacksIn(lacks)}.`
      : '',
    closest
      ? ` The ones most like it ask ${shownAmount(closest.low)} to ${shownAmount(closest.high)} ${closest.currency ?? currency}: tell the player that too.`
      : ''
  ].join('')
}

function toldRange(worth: Extract<CopiedWorth, { is: 'range' }>): string {
  const {
    low,
    high,
    currency,
    total,
    sellers,
    trust,
    why,
    canCheck,
    checked,
    atLeast,
    atMost,
    ofBase,
    ofPart
  } = worth
  const isLeftOut = (ofBase || ofPart) && why === 'without-one'
  const reason = !isLeftOut
    ? WHY[reasonSaid(why, total)]
    : ofBase
      ? 'only its base was looked for, without what the rest of it adds'
      : 'some of its lines were left out of the search'
  const [least, most] = [shownAmount(low), shownAmount(high)]
  const asked = least === most ? `${least}` : `${least} to ${most}`
  const up = `ask up to ${asked} ${currency}, so it is worth from ${asked} ${currency} up`
  const from = {
    worse: `The ones that came are worse than it and ${up}`,
    spread: `The ones that came ask prices far apart. The first of them that agree ask about ${asked} ${currency}, so it is worth from there up`,
    other: `The ones that came only say from where its price goes up. They ${up}`
  }
  const about = `${
    atMost
      ? `Others like it ask ${most} ${currency} and nobody took them in days, so it is worth at most ${most} ${currency}`
      : !atLeast
        ? `Others like it ask ${asked} ${currency}`
        : why === 'unknown-mod'
          ? `The app did not understand all of it. The ones that came may be worse than it and ${up}`
          : isLeftOut
            ? `The search left part of it out. The ones that came may be worse than it and ${up}`
            : why === 'set-apart'
              ? `It has something the ones that came were not compared by. They ${up}`
              : from[whyFrom(worth)]
  }: ${total} for sale, read from ${sellers} sellers. Trust in it: ${TRUST[trust]}, because ${reason}. The app shows the player the same trust and reason.${toldLikeness(worth)}`
  const more =
    canCheck && !checked && trust !== 'high'
      ? ' To see only the ones as good or better you may call this once more with "look_closer" true.'
      : ''
  const advice = saleAdvice(worth)
  if (advice.is === 'leave') {
    return `${about} Others as good go for next to nothing: tell the player it is not worth the time to list it.`
  }
  if (advice.is === 'above') {
    return `${about} Tell the player "from ${asked} ${currency} up", never a closed range or a lower number, and to list it above that and lower it little by little.${more} ${RULE}`
  }
  if (advice.is === 'below') {
    return `${about} Tell the player "up to ${most} ${currency}", never more than that, and to list it below that and lower it little by little.${more} ${RULE}`
  }
  if (advice.is !== 'price') {
    return `${about} Give the player only that range and the reason, and no price to list it for. When in doubt they start higher and lower it little by little.${more} ${RULE}`
  }
  const { quick, patient, currency: coin } = advice.prices
  return `${about} To list it: ${quick} ${coin} to sell soon${
    patient === null ? '' : `, or ${patient} ${coin} with patience`
  }. Tell the player these, how much to trust them and why, in two short sentences, without a link.${more} ${RULE}`
}

const toldPaid = async (
  text: string,
  { paidFor }: Partial<Pick<TradeValueDesk, 'paidFor'>>
): Promise<string> => {
  const paid = await paidFor?.(text).catch(() => null)
  return paid
    ? ` The player paid ${shownAmount(paid.amount)} ${paid.currency} for this very item: say it beside the value.`
    : ''
}

const NOT_COMPARED =
  'The app cannot compare this item with others. Tell the player that, and give no number.'

/** What has its price in the app's own file is never looked for on the site, nor what comes in piles. */
function pileOf(
  text: string,
  ofPile: ((name: string) => ItemPrice | null) | undefined
): { readonly name: string; readonly price: ItemPrice | null } | null {
  if (!isNotWorn(text)) {
    return null
  }
  const names = stackNames(text).map((name) => ({ name, price: ofPile?.(name) ?? null }))
  const type = typeOfItem(text)
  return (
    names.find(({ price }) => price?.is === 'price') ??
    (type && isExchanged(type, text) ? (names[0] ?? null) : null)
  )
}

/** What to sell an item of the player for: the same search, value and trust their own Ctrl+C gives. Null
 *  when the AI did not ask for it. */
export async function toldItemToSell(
  args: Record<string, unknown>,
  outside: {
    readonly value: Pick<TradeValueDesk, 'askedByAi'> & Partial<Pick<TradeValueDesk, 'paidFor'>>
    readonly asking: AskingForAi
    readonly now: () => number
    readonly league: string
    /** The price of today of what comes in piles. */
    readonly ofPile?: ((name: string) => ItemPrice | null) | undefined
    readonly why: (wrong: NotAnswered) => string
  }
): Promise<{ readonly text: string; readonly ok: boolean } | null> {
  const { item_to_sell: raw, look_closer: isCloser } = args
  if (raw === undefined || raw === null || raw === '') {
    return null
  }
  if (typeof raw !== 'string' || raw.length > LONGEST_COPY || !isItemText(raw)) {
    throw new WrongAsk(
      '"item_to_sell" must be the whole text of the item, as the game copies it with Ctrl+C.'
    )
  }
  const text = itemAlone(raw)
  if (isPortugueseItem(text)) {
    throw new WrongAsk('"item_to_sell" must be in English, with the same lines.')
  }
  if (isBoundItem(text)) {
    return { ok: true, text: 'It is bound to the character or the account, so it cannot be sold.' }
  }
  const pile = pileOf(text, outside.ofPile)
  if (pile) {
    return { ok: true, text: toldPile(pile.name, pile.price, outside.league, outside.now()) }
  }
  const giveUpAt = outside.now() + MOST_WAIT_MS
  const share = toldShare(text)
  const worth = await outside.value.askedByAi(text, isCloser === true, {
    search: (query) => outside.asking.search(query, giveUpAt, 'asc'),
    read: (found) => outside.asking.listed(found, giveUpAt)
  })
  switch (worth?.is) {
    case 'range':
      return { ok: true, text: `${toldRange(worth)}${share}${await toldPaid(text, outside.value)}` }
    case undefined:
      return {
        ok: true,
        text: isUnidentified(text)
          ? 'The item is not identified yet: the player identifies it first.'
          : `${NOT_COMPARED}${share}`
      }
    case 'none':
      return {
        ok: true,
        text: `Nobody is selling one like it to be bought at once, so the app has no price for it. That does not mean it is worth nothing.${
          worth.canCheck ? ' You may call this once more with "look_closer" true.' : ''
        } Tell the player that, and give no number.${share}`
      }
    case 'unsure':
      return {
        ok: true,
        text: `Others are for sale, but what they ask does not say what this one is worth: ${
          worth.lacks.length > 0
            ? `none of them could be compared by ${lacksIn(worth.lacks)}`
            : 'no two of them ask about the same'
        }. Tell the player that the app cannot tell its price and why, and give no number.${share}`
      }
    case 'wait':
    case 'stopped':
      return { ok: false, text: outside.why({ is: worth.is, until: worth.until }) }
    case 'league':
    case 'failed':
      return { ok: false, text: outside.why({ is: worth.is }) }
    default:
      return {
        ok: true,
        text: `${NOT_COMPARED}${share}`
      }
  }
}
