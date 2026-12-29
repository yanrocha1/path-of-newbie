import type { CopiedCloser } from '../../../shared/poe2/copied-item/copied-item'
import type { Paid } from '../../../shared/poe2/shopping/paid-for'
import {
  closerLook,
  closerSearch,
  rangeFound,
  searchOfItem,
  secondSearch,
  toDoWithout,
  whyUnsure,
  withoutRefused,
  worthOfBoth,
  type Answer,
  type BaseFacts,
  type Checkable,
  type CopiedWorth,
  type Guess,
  type Second,
  type TradeStats,
  type UniqueRolls,
  type ValueSearch
} from '../../../shared/poe2/trade'
import type { KeptAdsDesk } from '../price-curve/kept-ads-desk'
import { createCurveBeside, withGuess } from './curve-beside'
import { createKeptWorth } from './kept-worth'
import {
  canCheck,
  closerOne,
  isSame,
  KEEP_ITEM_MS,
  keepMs,
  keyOf,
  nameOf,
  whyNoSearch
} from './search-keys'
import { answersBy, createTradeAnswers, type Asking } from './trade-answer'
import {
  createTradeTurns,
  type NotAnswered,
  type TradeTurns,
  type TradeTurnsOutside
} from './trade-turns'
export { KEEP_BASE_MS, KEEP_ITEM_MS } from './search-keys'
export { STOP_MS } from './trade-turns'

const MINUTE = 60_000
const AFTER_FAILURE_MS = MINUTE

/** What the trade site says of a copied item: one search and one reading for each copy, and once more by
 *  itself when those did not say enough. One copy at a time, and nothing without one. */
export function createTradeValueDesk(
  outside: TradeTurnsOutside & {
    readonly stats: () => Promise<TradeStats>
    /** What varies in each unique. */
    readonly uniques: () => Promise<UniqueRolls>
    /** What each base has before any mod. */
    readonly bases?: () => Promise<BaseFacts>
    /** What one of a currency is worth in exalted today. */
    readonly inExalted: (currency: string) => number | null
    /** What the person said they paid for it, as the shopping list keeps it. */
    readonly paid?: (text: string) => Promise<Paid | null>
    /** That is of another day. */
    readonly hasOldRates: () => boolean
    /** What the ads already read say of pieces with about the same number. */
    readonly curve?: Pick<KeptAdsDesk, 'first' | 'together' | 'keep' | 'erase'>
  },
  /** Given when somebody else asks the site too. */
  turns: TradeTurns = createTradeTurns(outside)
) {
  const { league, now, wait } = turns
  const { keep, known, retold } = createKeptWorth(now)
  const curve = createCurveBeside(outside.curve, outside.inExalted)
  const answerTo = createTradeAnswers(turns, curve.seen)
  /** The first answer, when another copy came before the second search. */
  let half: { readonly key: string; readonly first: Answer; readonly until: number } | null = null
  /** How many copies are being looked for, or waiting for their turn. */
  let waiting = 0

  /** The filters the site does not take, until the app is closed. */
  const refused = new Set<string>()

  async function searchFor(text: string, missed?: readonly string[]): Promise<ValueSearch | null> {
    const search = await searchOfItem(text, outside, missed)
    return search && !refused.has(nameOf(search)) ? withoutRefused(search, refused) : null
  }

  /** Never asked again by itself: what was learned here is for the next copy. */
  function notAnswered(of: ValueSearch, wrong: NotAnswered): CopiedWorth {
    const { query: search } = of
    if (wrong.is !== 'failed') {
      return { ...wrong, search }
    }
    if (wrong.badSearch) {
      const names = toDoWithout(search)
      names.forEach((name) => refused.add(name))
      if (names.length === 0 && of.mayBeUnknown) {
        refused.add(nameOf(of))
        return { is: 'unasked' }
      }
    }
    return keep(keyOf(of), { is: 'failed', search }, AFTER_FAILURE_MS)
  }

  function nothing(of: ValueSearch): CopiedWorth {
    const none = { is: 'none', search: of.query, ...canCheck(of, 0) } as const
    // Just seen for another item: the site is asked nothing more for it.
    const next = of.closer?.isLooserOfBase ? closerOf(of, none) : null
    const base = next ? known(keyOf(next.of)) : null
    return next && base?.is === 'range' ? next.both(base) : keep(keyOf(of), none, keepMs(of))
  }

  const about = () => ({ now: now(), hasOldRates: outside.hasOldRates(), league })

  const secondOf = (of: ValueSearch, first: Answer): Second | null => {
    const range = first.total > 0 ? rangeFound(of, first, outside.inExalted, about()) : null
    const low = range && range.low * (outside.inExalted(range.currency) ?? 1)
    const next = secondSearch(of, { total: first.total, low }, outside.inExalted)
    const taken = next && withoutRefused({ ...of, query: next.query }, refused)
    return next && taken && !refused.has(nameOf(taken)) ? { ...next, query: taken.query } : null
  }

  /** `second` is null when it was needed and the app could not ask. */
  function worthOf(
    of: ValueSearch,
    first: Answer,
    next: Second | null,
    second: Answer | null = null
  ): CopiedWorth {
    const range = next
      ? worthOfBoth(of, first, next, second, outside.inExalted, about())
      : first.total > 0
        ? rangeFound(of, first, outside.inExalted, about())
        : null
    if (!range) {
      return first.total + (second?.total ?? 0) === 0
        ? nothing(of)
        : keep(keyOf(of), { is: 'no-price', search: of.query }, keepMs(of))
    }
    const lacks = whyUnsure(of, range, outside.inExalted)
    if (lacks) {
      // Without the second search it is asked again sooner.
      return keep(
        keyOf(of),
        { is: 'unsure', search: range.search, lacks },
        next && !second ? AFTER_FAILURE_MS : keepMs(of)
      )
    }
    return keep(
      keyOf(of),
      { ...range, ...(second === null && canCheck(of, range.total)) },
      // What is told without the second search is asked again sooner.
      next && !second ? AFTER_FAILURE_MS : keepMs(of)
    )
  }

  /** The value held by the curve, which is also what is told of the same item later. */
  const heldWorth = async (
    text: string,
    ...[of, ...answers]: Parameters<typeof worthOf>
  ): Promise<CopiedWorth> =>
    retold(keyOf(of), await curve.held(text, worthOf(of, ...answers), [answers[0], answers[2]]))

  /** The second search of an item that already has its answer. Null when there is nothing more to ask. */
  function closerOf(
    of: ValueSearch,
    first: Checkable
  ): {
    readonly of: ValueSearch
    readonly both: (second: Checkable) => Checkable
  } | null {
    // Of what already came from a second search, there is nothing more to ask.
    const isDone = first.checked || (first.is === 'range' && !isSame(first.search, of.query))
    const next = isDone ? null : closerSearch(of, first.is === 'range' ? first.total : 0)
    return (
      next && {
        of: closerOne(of, next),
        both: (second) => {
          const both = closerLook(first, second, next.how, outside.inExalted)
          keep(keyOf(of), both, KEEP_ITEM_MS)
          return both
        }
      }
    )
  }

  async function ask(
    text: string,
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
    const kept = half?.key === key && half.until > now() ? half.first : null
    half = null
    const first = kept ?? (await answerTo(search, key, signal))
    if (!first) {
      return null
    }
    if ('is' in first) {
      return notAnswered(of, first)
    }
    const next = secondOf(of, first)
    if (!next) {
      return heldWorth(text, of, first, null)
    }
    // While the site asks for a pause, one search is all there is.
    if (turns.held()) {
      return heldWorth(text, of, first, next)
    }
    await wait(Math.max(0, turns.freeAt('search') - now()))
    const second = signal.aborted ? null : await answerTo(next.query, `${key} ${next.how}`, signal)
    if (!second) {
      half = { key, first, until: now() + MINUTE }
      return null
    }
    if ('is' in second) {
      notAnswered({ ...of, query: next.query }, second)
      return heldWorth(text, of, first, next)
    }
    return heldWorth(text, of, first, next, second)
  }

  return {
    /** What was kept of the ads that were read. */
    forgetSeen: curve.erase,
    /** Asks the site nothing. */
    paidFor: async (text: string): Promise<Paid | null> => (await outside.paid?.(text)) ?? null,
    /** Tells what is known of the item, at once and again when the site answers. `unasked` for what is not
     *  looked for there. */
    async of(
      text: string,
      signal: AbortSignal,
      tell: (worth: CopiedWorth) => void,
      missed?: readonly string[]
    ): Promise<void> {
      let told: CopiedWorth['is'] | null = null
      let guess: Guess | null = null
      const say = (worth: CopiedWorth | null): void => {
        if (worth && !signal.aborted && worth.is !== told) {
          told = worth.is
          tell(withGuess(worth, guess))
        }
      }
      const search = await searchFor(text, missed)
      if (!search) {
        say({ is: whyNoSearch(text) })
        return
      }
      const { query } = search
      const already = known(keyOf(search))
      guess = already?.is === 'range' ? null : await curve.guess(text)
      say(already ?? { is: waiting > 0 ? 'queued' : 'looking', search: query })
      if (already) {
        return
      }
      waiting += 1
      const turn = turns.inTurn('copied', async () => {
        if (!signal.aborted) {
          say(await ask(text, search, signal, say))
        }
      })
      await turn
        .catch((error: unknown) => {
          console.error('[poe2] the value of the copied item was not found', error)
          say({ is: 'failed', search: query })
        })
        .finally(() => {
          waiting -= 1
          curve.keepSeen()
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
        signal.aborted ? null : ask(text, next.of, signal, () => undefined)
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
    async askedByAi(text: string, isCloser: boolean, by: Asking): Promise<CopiedWorth | null> {
      const search = await searchFor(text)
      const look = async (of: ValueSearch): Promise<CopiedWorth> => {
        const again = known(keyOf(of))
        if (again) {
          return again
        }
        const first = await answerBy(of.query)
        if ('is' in first) {
          return notAnswered(of, first)
        }
        const next = secondOf(of, first)
        const second = next && (await answerBy(next.query))
        if (second && 'is' in second) {
          notAnswered({ ...of, query: next!.query }, second)
          return heldWorth(text, of, first, next)
        }
        return heldWorth(text, of, first, next, second)
      }
      const answerBy = answersBy(by)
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
