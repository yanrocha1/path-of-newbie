import { numbersText, plainName, saysSomething } from '../../../shared/poe2/build-tools'
import {
  brokenBy,
  isTheirs,
  leftBeside,
  money,
  offerRefused,
  pieceAt,
  withOffer,
  type Offer,
  type OfferNumbers,
  type OfferRefused,
  type ShoppingList
} from '../../../shared/poe2/shopping'
import { shoppingData } from '../../../shared/poe2/shopping/shopping-told'
import { adText, adTitle, type TradeAd } from '../../../shared/poe2/trade-tools'
import type { Shopper } from '../shopping/measure-shopper'
import { balanceNow, toPutOn } from '../shopping/shopping-desk'
import type { TradeMarket } from '../trade-tools/trade-market'
import { nameIn } from './read-changes'
import {
  amountIn,
  balanceWords,
  lackWords,
  moneyWords,
  placeIn,
  type ShoppingParts
} from './shopping-words'
import { comparison, knownStats, shortOf, tableValues } from './told-numbers'
import { ToolRefused } from './tool-refused'

export const SAYS: Readonly<Record<OfferRefused, string>> = {
  'no-place':
    'That place is not in the plan. Put it there with plan_shopping first, and tell the player.',
  bought: 'The player already bought the piece of that place.',
  'too-many':
    'The player already has the links that may wait at once. Wait until they say of one that they bought it or that it is gone.',
  'no-money':
    'It costs more than what is left after the pieces already waiting. Look for a cheaper one.',
  'over-price':
    'It costs more than the most the plan allows for that place. Look for a cheaper one, or raise "most" with plan_shopping and say so.'
}

export function costIn(
  { amount, currency }: Pick<Offer, 'amount' | 'currency'>,
  list: ShoppingList,
  inExalted: ShoppingParts['inExalted']
): number {
  if (currency === list.currency) {
    return amount
  }
  const [one, own] = [inExalted(currency), inExalted(list.currency)]
  if (one === null || !own) {
    throw new ToolRefused(
      `The app does not know today what ${plainName(currency)} is worth in ${list.currency}. Choose an offer in ${list.currency}.`
    )
  }
  return money((amount * one) / own)
}

export const shown = ({ chosen, measured }: Shopper): OfferNumbers => {
  const values = tableValues(knownStats(chosen, measured))
  const all = {
    damage: values.total_dps ?? values.main_skill_dps,
    explosion: values.explosion_dps,
    life: values.life,
    shield: values.energy_shield,
    fire: values.fire_resistance,
    cold: values.cold_resistance,
    lightning: values.lightning_resistance,
    chaos: values.chaos_resistance
  }
  return Object.fromEntries(Object.entries(all).filter(([, value]) => value !== null))
}

export const NOT_COUNTED =
  'How far the player is in the campaign is not known, so the resistances cannot be counted. Ask in which act they are and call plan_shopping with "penalty": 0 in act 1, 10 more for each act, 60 after the campaign.'

/** The piece as the list keeps it. */
export const offerOf = (
  ad: TradeAd,
  of: Pick<Offer, 'cost' | 'link' | 'before' | 'after'>
): Offer => ({
  id: ad.id,
  name: plainName(ad.name ?? ad.base),
  amount: ad.amount,
  currency: ad.currency,
  text: adText(ad),
  at: Date.now(),
  ...of
})

export function marketOf({ market }: ShoppingParts): TradeMarket {
  const open = market()
  if (!open) {
    throw new ToolRefused('This app cannot look at the trade site now.')
  }
  return open
}

export async function pickPiece(
  parts: ShoppingParts,
  args: Record<string, unknown>,
  signal: AbortSignal
): Promise<string> {
  const { desk, measure, inExalted } = parts
  const market = marketOf(parts)
  const folder = await desk.folder()
  const list = await desk.read()
  if (!list) {
    throw new ToolRefused('There is no list yet: make the plan with plan_shopping first.')
  }
  const place = placeIn(args.place)
  const reference = nameIn(args.reference, 'reference')
  const chosen = market.adOf(reference)
  if (!chosen) {
    throw new ToolRefused(
      `There is no item "${plainName(reference)}". Use a reference that find_items_for_sale gave now.`
    )
  }
  const mayGo = (ad: TradeAd): void => {
    if (list.pieces.some((one) => one.place !== place && isTheirs({ pieces: [one] }, ad.id))) {
      throw new ToolRefused(
        'That item is already in another place of the list, and there is only one of it. Choose another.'
      )
    }
    const refused = offerRefused(list, place, costIn(ad, list, inExalted))
    if (refused) {
      throw new ToolRefused(SAYS[refused])
    }
  }
  mayGo(chosen)
  if (pieceAt(list, place)?.inSet) {
    throw new ToolRefused(
      'That piece is of the set: alone it could leave the player unable to close the rest. Search each place of the set with "for_place" and call choose_set.'
    )
  }
  const others = toPutOn(list.pieces)
  const { penalty, goal } = list
  const before = await measure({ pieces: others, penalty }, signal)
  const level = before.chosen.build.character.level
  const wearing = async (ad: TradeAd): Promise<Shopper> => {
    const { level: asks = 0 } = ad.requires
    if (asks > level) {
      throw new ToolRefused(
        `It asks for level ${asks} and the player is at ${level}: they cannot use it now.`
      )
    }
    const worn = await measure(
      { pieces: [...others, { place, text: adText(ad) }], penalty },
      signal
    )
    const [was, will] = [balanceNow(before, goal), balanceNow(worn, goal)]
    if (!was || !will) {
      throw new ToolRefused(NOT_COUNTED)
    }
    const broken = brokenBy(was, will)
    if (broken.length > 0) {
      throw new ToolRefused(
        `With it the character would be short of ${lackWords(broken)}, which they have now. Choose another one. If it only works together with others, plan those places again with "in_set": true.`
      )
    }
    return worn
  }
  const own = await wearing(chosen)
  let after = own
  let best = args.this_one === true ? null : await market.cheapest(reference)
  const cheaper = best && best.reference !== reference ? market.adOf(best.reference) : null
  if (best && cheaper) {
    try {
      mayGo(cheaper)
      after = await wearing(cheaper)
    } catch (error) {
      if (!(error instanceof ToolRefused)) {
        throw error
      }
      best = {
        reference,
        told: `One as good in what was asked for costs ${cheaper.amount} ${cheaper.currency}, but does not fit this player: ${error.message} So the one you chose stays.`
      }
    }
  }
  let made = await market.linkTo(best?.reference ?? reference)
  if (made.is === 'none' && best && best.reference !== reference) {
    // Somebody bought the cheaper one meanwhile.
    made = await market.linkTo(reference)
    after = own
    best = null
  }
  if (made.is === 'none') {
    throw new ToolRefused(made.told)
  }
  // The site may have shown it changed since.
  const costNow = costIn(made.ad, list, inExalted)
  const offer = offerOf(made.ad, {
    cost: costNow,
    link: made.link,
    before: shown(before),
    after: shown(after)
  })
  let late: OfferRefused | null = null
  // After Stop, or with the time over, the AI was already told that nothing was changed.
  signal.throwIfAborted()
  await desk.change((now) => {
    late = now ? offerRefused(now, place, costNow) : 'no-place'
    return now && !late ? withOffer(now, place, offer) : now
  }, folder)
  if (late) {
    throw new ToolRefused(SAYS[late])
  }
  const done = await desk.recount(folder, signal)
  const table = comparison(before.chosen, before.measured, [
    { name: offer.name, draft: 'new', chosen: after.chosen, measured: after.measured }
  ])
  const isShown = saysSomething(table)
  const { amount, currency } = made.ad
  return [
    numbersText(table, isShown),
    made.told,
    ...(best ? [best.told] : []),
    `It is in the "O que melhorar" ("What to improve") tab too: ${adTitle(made.ad)}, ${amount} ${currency}${currency === list.currency ? '' : `, about ${costNow} ${list.currency}`}. After it, ${leftBeside(done ?? list, null)} ${list.currency} would be left.`,
    ...(done ? [balanceWords(done)] : []),
    ...shortOf(after.measured).filter((line) => !line.startsWith('It is short')),
    `Say in one line why this one.${isShown ? ' Do not write its numbers again: the player sees them.' : ''}`
  ].join('\n')
}

export async function markPiece(
  { desk }: ShoppingParts,
  args: Record<string, unknown>,
  signal: AbortSignal
): Promise<string> {
  const place = placeIn(args.place)
  const as = nameIn(args.as, 'as').toLowerCase()
  if (as !== 'bought' && as !== 'gone') {
    throw new ToolRefused('"as" must be "bought" or "gone", as the player said.')
  }
  const [list, folder] = [await desk.read(), await desk.folder()]
  const offer = list && pieceAt(list, place)?.offer
  if (!offer) {
    throw new ToolRefused(
      'No item was found for that place yet, so there is nothing to mark. See the list with see_shopping.'
    )
  }
  const paid = args.paid === undefined ? undefined : amountIn(args.paid, 'paid')
  await desk.mark({ place, offer: offer.id, as }, paid)
  const now = await desk.recount(folder, signal)
  return [
    ...(now ? [shoppingData(now), moneyWords(now), balanceWords(now)] : []),
    as === 'bought'
      ? 'Say in one line what is left and what changed for the other pieces. Remind them to point at the new piece in the game and press Ctrl+C, so that the app knows they wear it. Then ask if they are ready for the next one.'
      : 'Say in one line what changed for the others. The next search asks for what is missing now, not for a copy of the item that sold.'
  ].join('\n')
}
