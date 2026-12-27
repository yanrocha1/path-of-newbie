import { setTimeout as delay } from 'node:timers/promises'
import { tradeLink, type TradeQuery } from '../../../shared/poe2/trade'
import {
  exactLines,
  exactQuery,
  hasSamePrice,
  isSameItem,
  withoutSeller,
  type ExactLine,
  type ExactStep,
  type StatTexts,
  type TradeAd
} from '../../../shared/poe2/trade-tools'
import type { AskingForAi } from './asking-for-ai'
import { keepSellerLink } from './seller-links'

const MOST_SEARCHES = 3
/** Good items are gone in minutes: the link does not wait longer than this for the site to confirm it. */
const CHECK_MS = 4_000

export type OneItemLink =
  /** Opens it alone, or `total` equal to it. */
  | { readonly is: 'item'; readonly link: string; readonly total: number; readonly ad: TradeAd }
  | {
      readonly is: 'few'
      readonly link: string
      readonly total: number
      readonly ad: TradeAd
      /** A line that the others do not have, as far as was seen. */
      readonly line: string | null
    }
  /** Made from the ad alone: looking at the site again would have kept the person waiting. */
  | { readonly is: 'unchecked'; readonly link: string; readonly ad: TradeAd }
  | { readonly is: 'sold' }
  /** No search of the app finds it. */
  | { readonly is: 'not-found' }

/** What the `tight` search asks for besides the lines tells them apart. */
const isApart = (one: TradeAd, other: TradeAd): boolean =>
  !hasSamePrice(one, other) ||
  one.itemLevel !== other.itemLevel ||
  (one.quality !== null && one.quality !== other.quality) ||
  (one.runeSockets > 0 && one.runeSockets !== other.runeSockets) ||
  one.corrupted !== other.corrupted

type Ready = { readonly query: TradeQuery; readonly link: string }

/** The search, and the link the conversation may keep, without the lines that tell least when all of
 *  them do not fit. Asks nobody. */
async function fitting(
  ad: TradeAd,
  lines: readonly ExactLine[],
  step: ExactStep,
  league: string
): Promise<Ready | null> {
  for (let many = lines.length; many >= 0; many -= 1) {
    const query = exactQuery(ad, lines.slice(0, many), step)
    const exact = await tradeLink(query, league).catch(() => null)
    if (exact !== null) {
      const link = await tradeLink(withoutSeller(query), league)
      keepSellerLink(link, exact)
      return { query, link }
    }
  }
  return null
}

/** Only the link, asking nobody; null when no search of the app would find it. */
export const linkFor = async (
  ad: TradeAd,
  texts: StatTexts,
  league: string
): Promise<string | null> =>
  (await fitting(ad, exactLines(ad, texts), 'tight', league))?.link ?? null

/** The link is made at once from the ad. The site is only asked to confirm it when it may be asked now,
 *  and never makes the person wait. */
export async function oneItemLink(of: {
  readonly chosen: TradeAd
  /** The search it came from, by the site's name. */
  readonly foundBy: string
  readonly texts: StatTexts
  readonly league: string
  readonly asking: AskingForAi
  readonly patience?: number
}): Promise<OneItemLink> {
  const { chosen, foundBy, texts, league, asking } = of
  const first = await fitting(chosen, exactLines(chosen, texts), 'whole', league)
  if (!first) {
    return { is: 'not-found' }
  }
  let isLate = false

  async function check(start: Ready): Promise<OneItemLink> {
    let ad = chosen
    let ready = start
    let step = 'whole' as ExactStep
    /** Known to have it, for when nothing better is confirmed. */
    let among: OneItemLink | null = null
    /** By what was read, the tighter link leaves it alone, though the site did not confirm it. */
    let isAlone = false
    const next = async (to: ExactStep): Promise<boolean> => {
      const made = await fitting(ad, exactLines(ad, texts), to, league)
      step = to
      ready = made ?? ready
      return made !== null
    }
    const readNow = async (id: string, items: readonly string[]) =>
      isLate ? null : asking.adsNow({ id, items, total: items.length })

    for (let searches = 0; searches < MOST_SEARCHES && !isLate; searches += 1) {
      const { query, link } = ready
      const found = await asking.searchSoon(query)
      if (found.is !== 'ok') {
        if (among) {
          return isAlone ? { is: 'unchecked', link, ad } : among
        }
        // Reading it alone has a limit of its own, and still tells whether it was sold.
        const read = searches === 0 ? await readNow(foundBy, [ad.id]) : null
        const now = read?.is === 'ok' ? read.value.find(({ id }) => id === ad.id) : ad
        return now ? { is: 'unchecked', link, ad: now } : { is: 'sold' }
      }
      const { id, items, total } = found.value
      const isThere = items.includes(ad.id)
      const isWhole = total <= items.length
      const read = await readNow(id, isThere ? items : [ad.id])
      if (read?.is !== 'ok') {
        return isThere
          ? { is: total === 1 ? 'item' : 'few', link, total, ad, line: null }
          : { is: 'unchecked', link, ad }
      }
      const now = read.value.find((one) => one.id === ad.id)
      if (!now) {
        return { is: 'sold' }
      }
      const isChanged = !isSameItem(ad, now)
      ad = now
      if (isThere) {
        const others = read.value.filter((one) => one.id !== now.id)
        const areEqual =
          isWhole && others.every((other) => isSameItem(now, other) && hasSamePrice(now, other))
        if (areEqual) {
          return { is: 'item', link, total: others.length + 1, ad }
        }
        const line = now.lines.find(({ text }) =>
          others.every(
            (other) => isSameItem(now, other) || !other.lines.some((one) => one.text === text)
          )
        )
        among = { is: 'few', link, total, ad, line: (isWhole && line?.text) || null }
        isAlone = isWhole && others.every((other) => isApart(now, other))
        if (step !== 'whole' || !(await next('tight'))) {
          return among
        }
      } else if (among) {
        return among
      } else if (isChanged) {
        await next('whole')
      } else if (ad.rarity === 'unique' || step === 'loose' || !(await next('loose'))) {
        // Nothing is left to take out: who sells it always stays.
        return { is: 'not-found' }
      }
    }
    return among ?? { is: 'unchecked', link: ready.link, ad }
  }

  const stop = new AbortController()
  const late = delay(of.patience ?? CHECK_MS, null, { signal: stop.signal }).then(
    (): OneItemLink => {
      isLate = true
      return { is: 'unchecked', link: first.link, ad: chosen }
    }
  )
  late.catch(() => undefined)
  return Promise.race([check(first), late]).finally(() => stop.abort())
}
