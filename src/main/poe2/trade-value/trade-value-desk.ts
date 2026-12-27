import { isUnidentified } from '../../../shared/poe2/copied-item/item-text'
import type { CopiedCloser } from '../../../shared/poe2/copied-item/copied-item'
import type { Paid } from '../../../shared/poe2/shopping/paid-for'
import {
  closerLook,
  closerSearch,
  listedRange,
  searchOfItem,
  toDoWithout,
  withoutRefused,
  type Checkable,
  type CopiedWorth,
  type Listed,
  type TradeQuery,
  type TradeStats,
  type UniqueRolls,
  type ValueSearch
} from '../../../shared/poe2/trade'
import type { Found } from './trade-site'
import {
  BETWEEN_MS,
  createTradeTurns,
  type NotAnswered,
  type TradeTurns,
  type TradeTurnsOutside
} from './trade-turns'
export { STOP_MS } from './trade-turns'

const MINUTE = 60_000
export const KEEP_ITEM_MS = 10 * MINUTE
export const KEEP_BASE_MS = 30 * MINUTE
const AFTER_FAILURE_MS = MINUTE
const MOST_KEPT = 60

/** With what the item gives: two that are searched alike may be worth more or less than the same ads. */
const keyOf = ({ query, blind, like, isUnread }: ValueSearch): string =>
  JSON.stringify([query, blind, like, isUnread])

type Asked<T> = { readonly is: 'ok'; readonly value: T } | NotAnswered
type Kept = { readonly worth: CopiedWorth; readonly until: number }

/** What the trade site says of a copied item: one search and one reading for each copy, one copy at a
 *  time, and nothing without one. */
export function createTradeValueDesk(
  outside: TradeTurnsOutside & {
    readonly stats: () => Promise<TradeStats>
    /** What varies in each unique. */
    readonly uniques: () => Promise<UniqueRolls>
    /** What one of a currency is worth in exalted today. */
    readonly inExalted: (currency: string) => number | null
    /** What the person said they paid for it, as the shopping list keeps it. */
    readonly paid?: (text: string) => Promise<Paid | null>
    /** That is of another day. */
    readonly hasOldRates: () => boolean
  },
  /** Given when somebody else asks the site too. */
  turns: TradeTurns = createTradeTurns(outside)
) {
  const { site, league, now, wait } = turns
  const kept = new Map<string, Kept>()
  /** Searched and not read, because another copy came: the same item copied again goes on from here. */
  let unread: { readonly key: string; readonly found: Found; readonly until: number } | null = null
  /** How many copies are being looked for, or waiting for their turn. */
  let waiting = 0

  function keep(key: string, worth: CopiedWorth, ms: number): CopiedWorth {
    kept.delete(key)
    kept.set(key, { worth, until: now() + ms })
    for (const old of kept.keys()) {
      if (kept.size <= MOST_KEPT) {
        break
      }
      kept.delete(old)
    }
    return worth
  }

  function known(key: string): CopiedWorth | null {
    const found = kept.get(key)
    return found && found.until > now() ? found.worth : null
  }

  /** The filters the site does not take, until the app is closed. */
  const refused = new Set<string>()

  async function searchFor(text: string, missed?: readonly string[]): Promise<ValueSearch | null> {
    const search = await searchOfItem(text, outside, missed)
    return search && withoutRefused(search, refused)
  }

  /** Never asked again by itself: what was learned here is for the next copy. */
  function notAnswered(of: ValueSearch, wrong: NotAnswered): CopiedWorth {
    const { query: search } = of
    if (wrong.is !== 'failed') {
      return { ...wrong, search }
    }
    if (wrong.badSearch) {
      toDoWithout(search).forEach((name) => refused.add(name))
    }
    return keep(keyOf(of), { is: 'failed', search }, AFTER_FAILURE_MS)
  }

  const canCheck = (of: ValueSearch, total: number): { canCheck?: true } =>
    closerSearch(of, total) ? { canCheck: true } : {}
  const keepMs = ({ byBase }: ValueSearch): number => (byBase ? KEEP_BASE_MS : KEEP_ITEM_MS)

  const nothing = (of: ValueSearch): CopiedWorth =>
    keep(keyOf(of), { is: 'none', search: of.query, ...canCheck(of, 0) }, keepMs(of))

  function worthOf(of: ValueSearch, listed: readonly Listed[], total: number): CopiedWorth {
    const { query: search, blind: isBlind, isUnread, isOwn, like } = of
    const range = listedRange(listed, outside.inExalted, {
      total,
      now: now(),
      isBlind,
      ...(isUnread && { isUnread }),
      isOwn,
      isUnique: search.name !== undefined,
      like,
      query: search,
      hasOldRates: outside.hasOldRates()
    })
    return keep(
      keyOf(of),
      range
        ? { is: 'range', ...range, total, at: now(), league, search, ...canCheck(of, total) }
        : { is: 'no-price', search },
      keepMs(of)
    )
  }

  /** The second search of an item that already has its answer. Null when there is nothing more to ask. */
  function closerOf(
    of: ValueSearch,
    first: Checkable
  ): {
    readonly of: ValueSearch
    readonly both: (second: Checkable) => Checkable
  } | null {
    const next = first.checked ? null : closerSearch(of, first.is === 'range' ? first.total : 0)
    return (
      next && {
        of: { ...of, query: next.query, closer: undefined },
        both: (second) => {
          const both = closerLook(first, second, next.how, outside.inExalted)
          keep(keyOf(of), both, KEEP_ITEM_MS)
          return both
        }
      }
    )
  }

  async function ask(
    of: ValueSearch,
    signal: AbortSignal,
    say: (worth: CopiedWorth) => void
  ): Promise<CopiedWorth | null> {
    const { query: search } = of
    const key = keyOf(of)
    const again = known(key)
    if (again) {
      return again
    }
    const held = turns.held()
    if (held) {
      return { ...held, search }
    }
    const free = turns.freeAt('search') - now()
    if (free > 0) {
      say({ is: 'queued', search })
      await wait(free)
    }
    if (signal.aborted) {
      return null
    }
    say({ is: 'looking', search })
    let found = unread?.key === key && unread.until > now() ? unread.found : null
    unread = null
    if (!found) {
      // Kept before the question, so not even a crash in the middle asks twice in a row.
      await turns.limit({ search: now() + BETWEEN_MS })
      // Let finish even when the person copies another: what the site says of its limits is in the answer.
      const answer = await site.search(search, league)
      const wrong = await turns.learn('search', answer)
      if (wrong || answer.is !== 'ok') {
        return wrong && notAnswered(of, wrong)
      }
      found = answer.value
    }
    if (found.items.length === 0) {
      return nothing(of)
    }
    if (signal.aborted) {
      unread = { key, found, until: now() + MINUTE }
      return null
    }
    const listed = await site.read(found)
    const crooked = await turns.learn('read', listed)
    if (crooked || listed.is !== 'ok') {
      return crooked && notAnswered(of, crooked)
    }
    return worthOf(of, listed.value, found.total)
  }

  return {
    /** Asks the site nothing. */
    paidFor: async (text: string): Promise<Paid | null> => (await outside.paid?.(text)) ?? null,
    /** Tells what is known of the item, at once and again when the site answers. Nothing at all for what
     *  is not looked for there. */
    async of(
      text: string,
      signal: AbortSignal,
      tell: (worth: CopiedWorth) => void,
      missed?: readonly string[]
    ): Promise<void> {
      let told: CopiedWorth['is'] | null = null
      const say = (worth: CopiedWorth | null): void => {
        if (worth && !signal.aborted && worth.is !== told) {
          told = worth.is
          tell(worth)
        }
      }
      if (isUnidentified(text)) {
        say({ is: 'identify' })
        return
      }
      const search = await searchFor(text, missed)
      if (!search) {
        return
      }
      const { query } = search
      const already = known(keyOf(search))
      say(already ?? { is: waiting > 0 ? 'queued' : 'looking', search: query })
      if (already) {
        return
      }
      waiting += 1
      const turn = turns.inTurn('copied', async () => {
        if (!signal.aborted) {
          say(await ask(search, signal, say))
        }
      })
      await turn
        .catch((error: unknown) => {
          console.error('[poe2] the value of the copied item was not found', error)
          say({ is: 'failed', search: query })
        })
        .finally(() => {
          waiting -= 1
        })
    },
    /** One more search and one more reading for an item that already has its answer, and both together.
     *  Only when the person asks for it, and never twice of the same answer. Null when given up. */
    async closer(
      text: string,
      first: Checkable,
      signal: AbortSignal,
      missed?: readonly string[]
    ): Promise<Checkable | CopiedCloser | null> {
      const search = await searchFor(text, missed)
      const next = search && closerOf(search, first)
      if (!next) {
        return first
      }
      const second = await turns.inTurn('copied', async () =>
        signal.aborted ? null : ask(next.of, signal, () => undefined)
      )
      switch (second?.is) {
        case undefined:
          return null
        case 'range':
        case 'none':
          return next.both(second)
        case 'wait':
        case 'stopped':
          return { is: 'wait', until: second.until }
        default:
          return { is: 'failed' }
      }
    },
    /** The same for an item the person asks the AI about, through the AI's own turns and quota. What was
     *  just looked for is not asked again. */
    async askedByAi(
      text: string,
      isCloser: boolean,
      by: {
        readonly search: (query: TradeQuery) => Promise<Asked<Found>>
        readonly read: (found: Found) => Promise<Asked<readonly Listed[]>>
      }
    ): Promise<CopiedWorth | null> {
      const search = await searchFor(text)
      const look = async (of: ValueSearch): Promise<CopiedWorth> => {
        const again = known(keyOf(of))
        if (again) {
          return again
        }
        const found = await by.search(of.query)
        if (found.is !== 'ok') {
          return notAnswered(of, found)
        }
        if (found.value.items.length === 0) {
          return nothing(of)
        }
        const listed = await by.read(found.value)
        return listed.is === 'ok'
          ? worthOf(of, listed.value, found.value.total)
          : notAnswered(of, listed)
      }
      const first = search && (await look(search))
      const next =
        isCloser && (first?.is === 'range' || first?.is === 'none') && closerOf(search!, first)
      if (!next) {
        return first
      }
      const second = await look(next.of)
      return second.is === 'range' || second.is === 'none' ? next.both(second) : second
    }
  }
}

export type TradeValueDesk = ReturnType<typeof createTradeValueDesk>
