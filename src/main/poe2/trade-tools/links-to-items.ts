import { BoundedMap } from '../../../shared/collections/bounded-map'
import { tradeLink, type TradeQuery } from '../../../shared/poe2/trade'
import { offerIn, type StatTexts, type TradeAd } from '../../../shared/poe2/trade-tools'
import type { FileAnswer } from '../game-files/game-files'
import type { NotAnswered } from '../trade-value/trade-turns'
import type { AskingForAi } from './asking-for-ai'
import { cheapestAsGood, toldAsGood, type AsGood } from './cheapest-as-good'
import { oneItemLink } from './one-item-link'
import type { PlayerNow } from './player-now'
import { toldLink } from './told-link'
import type { SeenAd, TradeMarket } from './trade-market'
import type { HeaderFilters } from './wanted-searches'

const MINUTE = 60_000
const KEEP_FOUND_MS = 5 * MINUTE
/** A link given a moment ago is given again without asking the site. */
const KEEP_LINK_MS = 2 * MINUTE
const MOST_SETTLED = 30

export type Seen = SeenAd & {
  ad: TradeAd
  /** Only what costs close to the budget was seen: whether the player can use one that costs less. */
  readonly isUsable?: (ad: TradeAd) => boolean
}
type Settled = { readonly reference: string; readonly came: AsGood | { readonly unknown: string } }

const ok = (text: string): FileAnswer => ({ text, ok: true })
const refused = (text: string): FileAnswer => ({ text, ok: false })

/** The link to one of the items that the AI saw, or to a cheaper one as good. */
export function createLinks(of: {
  readonly asking: AskingForAi
  readonly league: string
  readonly now: () => number
  readonly why: (wrong: NotAnswered) => string
  readonly seen: Pick<BoundedMap<string, Seen>, 'get'>
  readonly referenceOf: (item: Seen) => string
  readonly known: (key: string) => FileAnswer | null
  readonly keep: (key: string, text: string, ms: number) => FileAnswer
  readonly instead: (why: string, search: TradeQuery) => Promise<FileAnswer>
  readonly playerNow: () => Promise<PlayerNow>
  readonly texts: () => Promise<StatTexts>
  readonly inExalted: (currency: string) => number | null
  readonly patience?: number
  readonly ofHeader: HeaderFilters
}) {
  const { asking, league, now, why, seen, referenceOf, known, keep, instead, playerNow } = of
  const settled = new BoundedMap<string, Settled & { readonly until: number }>({
    maxEntries: MOST_SETTLED
  })

  const settling = new Map<string, Promise<Settled | null>>()

  /** Which one to link to instead of the chosen one, asked of the site once, also when the AI asks for
   *  the same link twice at the same time. */
  function settle(reference: string): Promise<Settled | null> {
    const now =
      settling.get(reference) ?? settleNow(reference).finally(() => settling.delete(reference))
    settling.set(reference, now)
    return now
  }

  async function settleNow(reference: string): Promise<Settled | null> {
    const item = seen.get(reference)
    if (!item?.isUsable) {
      return null
    }
    const before = settled.get(reference)
    if (before && before.until > now()) {
      return before
    }
    const { ad: chosen, search, isUsable } = item
    const came = await cheapestAsGood({
      chosen,
      search,
      isUsable,
      texts: await of.texts(),
      asking,
      inExalted: of.inExalted,
      now,
      why,
      ofHeader: of.ofHeader
    })
    const isOther = !('unknown' in came) && came.foundBy !== null
    const made = {
      reference: isOther ? referenceOf({ ad: came.ad, search, foundBy: came.foundBy! }) : reference,
      came
    }
    settled.set(reference, { ...made, until: now() + KEEP_FOUND_MS })
    return made
  }

  async function linkToBest(args: Record<string, unknown>): Promise<FileAnswer> {
    const reference = String(args.reference ?? '').trim()
    const best = args.this_one === true ? null : await settle(reference)
    if (!best) {
      return link(reference)
    }
    const { ad: chosen } = seen.get(reference)!
    const made = await link(best.reference)
    if (best.reference !== reference && !offerIn(made.text)) {
      return link(reference)
    }
    const told = toldAsGood(best.came, chosen, reference, await playerNow(), now())
    return { ...made, text: `${made.text}\n${told}` }
  }

  async function link(reference: string): Promise<FileAnswer> {
    const item = seen.get(reference)
    if (!item) {
      return refused(
        `There is no item "${reference.slice(0, 40)}". Use a reference that find_items_for_sale gave, or look for the item again.`
      )
    }
    const before = known(reference)
    if (before) {
      return before
    }
    const made = await oneItemLink({
      chosen: item.ad,
      foundBy: item.foundBy,
      texts: await of.texts(),
      league,
      asking,
      patience: of.patience
    })
    switch (made.is) {
      case 'sold':
        return keep(
          reference,
          'That item is no longer for sale: somebody bought it, or it was taken down. Choose the next best one of those you saw and call link_to_item with it. Tell the player in a few words.',
          KEEP_FOUND_MS
        )
      case 'not-found':
        return instead('A link that opens only that item could not be made.', item.search)
      default: {
        item.ad = made.ad
        const spare = await tradeLink(item.search, league).catch(() => null)
        const text = toldLink(made, spare)
        return made.is === 'unchecked' ? ok(text) : keep(reference, text, KEEP_LINK_MS)
      }
    }
  }

  return {
    link,
    linkToBest,
    cheapest: (async (reference) => {
      const best = await settle(reference)
      const chosen = seen.get(reference)
      return best && chosen
        ? {
            reference: best.reference,
            told: toldAsGood(best.came, chosen.ad, reference, await playerNow(), now())
          }
        : null
    }) satisfies TradeMarket['cheapest']
  }
}
