import { BoundedMap } from '../../../shared/collections/bounded-map'
import { tradeLink, type TradeQuery } from '../../../shared/poe2/trade'
import {
  adTitle,
  linkReceipt,
  tradeOffersIn,
  type StatTexts,
  type TradeAd
} from '../../../shared/poe2/trade-tools'
import { SHOP_PLACES, type ShopPlace } from '../../../shared/poe2/shopping'
import type { FileAnswer } from '../game-files/game-files'
import type { NotAnswered } from '../trade-value/trade-turns'
import { BETWEEN_OF_SET_MS, type AskingForAi } from './asking-for-ai'
import { linkFor } from './one-item-link'

const MINUTE = 60_000
/** A set takes a while to buy: what was found for it stays this long, and is read again before a link. */
const KEEP_FOR_SET_MS = 60 * MINUTE
const CHECK_WAIT_MS = BETWEEN_OF_SET_MS + 1_000
const MOST_GONE = 200

export type SeenAd = {
  readonly ad: TradeAd
  readonly search: TradeQuery
  /** The search it came from, by the site's name. */
  readonly foundBy: string
}
export type LinkMade =
  | { readonly is: 'link'; readonly ad: TradeAd; readonly link: string; readonly told: string }
  | { readonly is: 'none'; readonly told: string }

/** What the shopping list sees of the trade site: what the AI already found there, in memory only. */
export type TradeMarket = {
  readonly adOf: (reference: string) => TradeAd | null
  /** With the link checked, as `link_to_item` makes it. */
  readonly linkTo: (reference: string) => Promise<LinkMade>
  /** With a budget: the one as good that costs least, which may be the same, and what to tell of it. */
  readonly cheapest: (
    reference: string
  ) => Promise<{ readonly reference: string; readonly told: string } | null>
  /** Null when nobody looked for that place, or too long ago. */
  readonly foundFor: (place: ShopPlace) => readonly TradeAd[] | null
  /** The person said it is gone: it never comes back, though the site may still show it. */
  readonly drop: (id: string) => void
  /** Reads these once, at most ten: those still for sale, as they are now. Null `ads`: nobody knows;
   *  `isLate`: only for lack of time, as the pause between two questions did not fit in `mostMs`. */
  readonly check: (
    ads: readonly TradeAd[],
    mostMs?: number
  ) => Promise<
    | { readonly ads: readonly TradeAd[] }
    | { readonly ads: null; readonly why: string; readonly isLate?: boolean }
  >
  /** Made from the ad alone, asking the site nothing. */
  readonly quickLink: (
    ad: TradeAd
  ) => Promise<{ readonly link: string; readonly receipt: string } | null>
}

export const placeOfSet = (raw: unknown): ShopPlace | null =>
  SHOP_PLACES.find((one) => one.toLowerCase() === String(raw).trim().toLowerCase()) ?? null

export function createTradeMarket(of: {
  readonly asking: AskingForAi
  readonly texts: () => Promise<StatTexts>
  readonly league: string
  readonly now: () => number
  readonly seen: (reference: string) => SeenAd | undefined
  readonly link: (reference: string) => Promise<FileAnswer>
  readonly cheapest: TradeMarket['cheapest']
  readonly why: (wrong: NotAnswered) => string
}) {
  const { asking, league, now, seen } = of
  const shelf = new Map<ShopPlace, { ads: readonly SeenAd[]; readonly at: number }>()
  const gone = new BoundedMap<string, true>({ maxEntries: MOST_GONE })
  const all = (): readonly SeenAd[] => [...shelf.values()].flatMap(({ ads }) => ads)

  const market: TradeMarket = {
    adOf: (reference) => seen(reference)?.ad ?? null,
    linkTo: async (reference) => {
      const { text } = await of.link(reference)
      const offer = tradeOffersIn(text)[0]
      const ad = seen(reference)?.ad
      // An open search is no item to buy.
      return offer && offer.opens !== 'search' && ad
        ? { is: 'link', ad, link: offer.link, told: text }
        : { is: 'none', told: text }
    },
    cheapest: of.cheapest,
    foundFor: (place) => {
      const found = shelf.get(place)
      return found && found.at > now() - KEEP_FOR_SET_MS
        ? found.ads.map(({ ad }) => ad).filter(({ id }) => !gone.has(id))
        : null
    },
    drop: (id) => void gone.set(id, true),
    check: async (ads, mostMs = CHECK_WAIT_MS) => {
      const items = ads.map(({ id }) => id)
      const foundBy = all().find(({ ad }) => ad.id === items[0])?.foundBy ?? ''
      const read = await asking.ads(
        { id: foundBy, items, total: items.length },
        now() + Math.min(mostMs, CHECK_WAIT_MS),
        BETWEEN_OF_SET_MS
      )
      if (read.is !== 'ok') {
        const isLate = read.is === 'wait' && read.until <= now() + CHECK_WAIT_MS
        return { ads: null, why: of.why(read), isLate }
      }
      const still = read.value.filter(({ id }) => items.includes(id))
      if (still.length === 0) {
        // Nobody saw yet how the site says that several are sold: nothing at all may also be a mistake.
        return {
          ads: null,
          why: 'The trade site gave nothing of any of them, so the app cannot tell whether they are sold.'
        }
      }
      const known = new Map(still.map((ad) => [ad.id, ad]))
      items.filter((id) => !known.has(id)).forEach(market.drop)
      for (const kept of shelf.values()) {
        kept.ads = kept.ads.map((one) => ({ ...one, ad: known.get(one.ad.id) ?? one.ad }))
      }
      return { ads: still }
    },
    quickLink: async (ad) => {
      const link = await linkFor(ad, await of.texts(), league)
      const found = all().find((one) => one.ad.id === ad.id)
      const spare = found && (await tradeLink(found.search, league).catch(() => null))
      const { amount, currency } = ad
      return link === null
        ? null
        : {
            link,
            receipt: linkReceipt({
              opens: 'few',
              link,
              title: adTitle(ad),
              amount,
              currency,
              ...(spare && { spare })
            })
          }
    }
  }
  return {
    market,
    /** Says to the AI only how many came: the app chooses among them. */
    keep(place: ShopPlace, ads: readonly SeenAd[]): string {
      shelf.set(place, { ads, at: now() })
      const many = market.foundFor(place)!.length
      return many === 0
        ? `Nothing that the player can use came for ${place}. Ask for less there, or change that piece of the plan.`
        : `${many} kept for ${place}. The app chooses among them: when every place of the set was searched, call choose_set.`
    }
  }
}
