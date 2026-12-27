import { BoundedMap } from '../../../shared/collections/bounded-map'
import { tradeTool } from '../../../shared/poe2/app-tools'
import {
  tradeLink,
  type TradeQuery,
  type TradeStats,
  type UniqueRolls
} from '../../../shared/poe2/trade'
import {
  isAsked,
  linkReceipt,
  sayUnsure,
  type NamesInEnglish,
  type StatTexts,
  type TradeAd,
  type WantedItem
} from '../../../shared/poe2/trade-tools'
import { SHOP_PLACES } from '../../../shared/poe2/shopping'
import type { ItemPrice } from '../../../shared/poe2/prices'
import type { FileAnswer } from '../game-files/game-files'
import type { NotAnswered, TradeTurns } from '../trade-value/trade-turns'
import type { TradeValueDesk } from '../trade-value/trade-value-desk'
import { BETWEEN_OF_SET_MS, createAskingForAi, MOST_WAIT_MS } from './asking-for-ai'
import { toldItemToSell } from './item-to-sell'
import { createLinks, type Seen } from './links-to-items'
import { NOT_KNOWN, type PlayerNow } from './player-now'
import { readWanted, WrongAsk } from './read-wanted'
import { asksMoreThan, onlyUpTo, toldAds } from './told-ads'
import { toldPile } from './told-pile'
import { createWantedSearches, type Search } from './wanted-searches'
import { whyNotAnswered } from './why-not-answered'
import { createTradeMarket, placeOfSet, type TradeMarket } from './trade-market'
import type { TradeToolRunner } from './trade-tools-door'

const MINUTE = 60_000
const KEEP_FOUND_MS = 5 * MINUTE
const MOST_ADS = 200
const MOST_ANSWERS = 30

type Kept = { readonly text: string; readonly until: number }

const ok = (text: string): FileAnswer => ({ text, ok: true })
const refused = (text: string): FileAnswer => ({ text, ok: false })

/** What the AI may do with the trade site: look for items and link to one. Nothing here is written to
 *  the disk but the site's limits, and nothing runs without a call of the AI. */
export function createTradeTools(outside: {
  readonly turns: TradeTurns
  readonly stats: () => Promise<TradeStats>
  readonly texts: () => Promise<StatTexts>
  readonly uniques: () => Promise<UniqueRolls>
  /** What one of a currency is worth in exalted today. */
  readonly inExalted: (currency: string) => number | null
  readonly player?: () => Promise<PlayerNow>
  /** The price of today of what comes in piles; null for what the file does not have. */
  readonly ofPile?: (name: string) => ItemPrice | null
  readonly inEnglish?: () => Promise<NamesInEnglish>
  /** What an item of the player is worth: the same answer their own copy gets. */
  readonly value: Pick<TradeValueDesk, 'askedByAi'>
  /** How long a link may wait to be checked, in ms. */
  readonly patience?: number
}): TradeToolRunner & { readonly market: TradeMarket } {
  const { turns } = outside
  const { league, now } = turns
  const asking = createAskingForAi(turns)
  const seen = new BoundedMap<string, Seen>({ maxEntries: MOST_ADS })
  const kept = new BoundedMap<string, Kept>({ maxEntries: MOST_ANSWERS })
  const { searchFor, blame, doubtOf, took } = createWantedSearches(outside)
  let last = 0

  const known = (key: string): FileAnswer | null => {
    const answer = kept.get(key)
    return answer && answer.until > now() ? ok(answer.text) : null
  }
  const keep = (key: string, text: string, ms: number): FileAnswer => {
    kept.set(key, { text, until: now() + ms })
    return ok(text)
  }

  function referenceOf(item: Seen): string {
    last += 1
    const reference = `item-${last}`
    seen.set(reference, item)
    return reference
  }

  /** The line that shows a button to an open search; none when it does not fit in a link. */
  const openSearch = (search: TradeQuery): Promise<string | null> =>
    tradeLink(search, league).then(
      (link) => linkReceipt({ opens: 'search', link }),
      () => null
    )

  async function instead(why: string, search: TradeQuery): Promise<FileAnswer> {
    const receipt = await openSearch(search)
    return receipt === null
      ? refused(why)
      : ok(
          `${receipt}\n${why} The app now shows the player a button to an open search on the trade site, which they open themselves. Tell them it is a search, not one item.`
        )
  }

  const why = (wrong: NotAnswered): string => whyNotAnswered(wrong, now())

  /** The site called the search wrong: what was never seen working is left out from now on. */
  async function notUnderstood(
    wanted: WantedItem,
    search: Search,
    isOfSet: boolean
  ): Promise<FileAnswer> {
    const blamed = blame(search)
    const without = await searchFor({ ...wanted, isOpen: true })
    const told = `The trade site did not take this search, probably for ${sayUnsure(blamed)}. The app leaves that out from now on. Tell the player what was left out, and do not search again in this answer.`
    return 'query' in without && !isOfSet ? instead(told, without.query) : refused(told)
  }

  const playerNow = async (): Promise<PlayerNow> =>
    (await outside.player?.().catch(() => null)) ?? NOT_KNOWN

  async function find(args: Record<string, unknown>): Promise<FileAnswer> {
    const toSell = await toldItemToSell(args, { value: outside.value, asking, now, why })
    if (toSell) {
      return toSell
    }
    const asked = readWanted(args)
    const isOfSet = args.for_place !== undefined && args.for_place !== null && args.for_place !== ''
    const place = isOfSet ? placeOfSet(args.for_place) : null
    if (isOfSet && place === null) {
      return refused(`"for_place" must be one of: ${SHOP_PLACES.join(', ')}.`)
    }
    const player = await playerNow()
    const { max_level, max_strength, max_dexterity, max_intelligence } = asked.numbers
    /** What the AI said goes before what the app knows: the player may have told it something newer. */
    const most = {
      level: max_level ?? player.level,
      str: max_strength ?? player.str,
      dex: max_dexterity ?? player.dex,
      int: max_intelligence ?? player.int
    }
    const wanted = {
      ...asked,
      numbers: {
        ...asked.numbers,
        ...(most.level !== null && { max_level: most.level }),
        ...(most.str !== null && { max_strength: most.str }),
        ...(most.dex !== null && { max_dexterity: most.dex }),
        ...(most.int !== null && { max_intelligence: most.int })
      }
    }
    const search = await searchFor(wanted)
    if ('wrong' in search) {
      return refused(
        `Nothing was searched yet. Correct this and call again:\n${search.wrong.map((one) => `- ${one}`).join('\n')}`
      )
    }
    if ('pile' in search) {
      return ok(toldPile(search.pile, outside.ofPile?.(search.pile) ?? null, league, now()))
    }
    if ('ask' in search) {
      return refused(
        `Nothing was searched: that is too open. Ask the player one thing only: ${search.ask}.`
      )
    }
    const { query, sought, leftOut } = search
    const isWorn = sought.of === 'worn'
    if (place && !isWorn) {
      return refused('"for_place" is only for what is worn.')
    }
    const upTo = isWorn ? onlyUpTo(most, player) : ''
    const isOnlyIn = asked.maxPrice !== undefined && outside.inExalted(asked.currency) === null
    const missing = [
      ...(leftOut.length > 0
        ? [
            `The site did not take ${sayUnsure(leftOut)}, so that was not asked for: check it in each and tell the player. `
          ]
        : []),
      ...(isOnlyIn
        ? [
            `The app does not know what ${asked.currency} is worth today, so this has only what is priced in it: tell the player that others may cost less. `
          ]
        : [])
    ].join('')
    if (args.open_search === true) {
      return instead(`${missing}No item was looked up.`, query)
    }
    const key = JSON.stringify([query, place, leftOut])
    const before = known(key)
    if (before) {
      return before
    }
    const giveUpAt = now() + MOST_WAIT_MS
    // The best that fits a budget is seldom the cheapest. Those of a set only have to close it together.
    const hasBudget = asked.maxPrice !== undefined && !place
    const found = await asking.search(
      query,
      giveUpAt,
      hasBudget ? 'desc' : 'asc',
      place ? BETWEEN_OF_SET_MS : 0
    )
    if (found.is === 'failed' && found.badSearch && doubtOf(search).length > 0) {
      return notUnderstood(wanted, search, place !== null)
    }
    if (found.is !== 'ok') {
      return place ? refused(why(found)) : instead(why(found), query)
    }
    const doubt = doubtOf(search)
    if (found.value.items.length === 0) {
      return place
        ? ok(shopping.keep(place, []))
        : keep(
            key,
            `${missing}Nothing like that is for sale now. ${upTo} ${
              doubt.length > 0
                ? `The app never saw the site take ${sayUnsure(doubt)}, so this is not certain: say so. `
                : ''
            }Ask for less once: fewer lines, lower values, or a higher price. If that finds nothing either, tell the player.`,
            KEEP_FOUND_MS
          )
    }
    took(doubt)
    const ads = await asking.ads(found.value, giveUpAt, place ? BETWEEN_OF_SET_MS : 0)
    if (ads.is !== 'ok') {
      return place ? refused(why(ads)) : instead(why(ads), query)
    }
    // A rune in it may ask for more than the search was told.
    const isUsable = (ad: TradeAd): boolean =>
      (!isWorn || asksMoreThan(ad, most).length === 0) && isAsked(sought, ad.base)
    const usable = ads.value.filter(isUsable)
    if (place) {
      return ok(
        shopping.keep(
          place,
          usable.map((ad) => ({ ad, search: query, foundBy: found.value.id }))
        )
      )
    }
    if (ads.value.length === 0) {
      return ok('What was for sale is already gone, or has no price. Look for something else.')
    }
    if (usable.length === 0) {
      return keep(
        key,
        ads.value.some((ad) => isAsked(sought, ad.base))
          ? `${ads.value.length} came, and all of them ask for more than the player has. ${upTo} Look for something else.`
          : 'The site gave only other flasks. Say the base of the charm in "base".',
        KEEP_FOUND_MS
      )
    }
    const told = usable.map((ad) => ({
      reference: referenceOf({
        ad,
        search: query,
        foundBy: found.value.id,
        ...(hasBudget && found.value.total > 1 && { isUsable })
      }),
      ad
    }))
    const which = hasBudget
      ? 'that cost closest to the most the player accepts, which is no price to reach,'
      : 'cheapest'
    return keep(
      key,
      toldAds(
        told,
        `${missing}${found.value.total} for sale. ${upTo} ${told.length} of the ones ${which} are below.`,
        player,
        now()
      ),
      KEEP_FOUND_MS
    )
  }

  const { link, linkToBest, cheapest } = createLinks({
    asking,
    league,
    now,
    why,
    seen,
    referenceOf,
    known,
    keep,
    instead,
    playerNow,
    texts: outside.texts,
    inExalted: outside.inExalted,
    patience: outside.patience
  })

  const shopping = createTradeMarket({
    asking,
    league,
    now,
    why,
    texts: outside.texts,
    seen: (reference) => seen.get(reference),
    link,
    cheapest
  })

  const run: TradeToolRunner = async (tool, args) => {
    const name = tradeTool(tool)
    if (
      name === null ||
      (args !== undefined && (typeof args !== 'object' || Array.isArray(args)))
    ) {
      return refused('There is no such tool.')
    }
    const fields = (args ?? {}) as Record<string, unknown>
    try {
      return await (name === 'find_items_for_sale' ? find(fields) : linkToBest(fields))
    } catch (error) {
      if (error instanceof WrongAsk) {
        return refused(error.message)
      }
      console.error('[poe2] the trade tools failed', error)
      return refused('The trade site could not be looked at now.')
    }
  }
  return Object.assign(run, { market: shopping.market })
}
