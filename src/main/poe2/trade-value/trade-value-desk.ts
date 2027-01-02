import type { CopiedCloser } from '../../../shared/poe2/copied-item/copied-item'
import type { Paid } from '../../../shared/poe2/shopping/paid-for'
import {
  closerLook,
  closerSearch,
  heldByRareLine,
  rangeFound,
  searchOfItem,
  secondSearch,
  toDoWithout,
  whyUnsure,
  withoutRefused,
  worthOfBoth,
  type Answer,
  type Checkable,
  type CopiedWorth,
  type Guess,
  type Second,
  type ValueSearch
} from '../../../shared/poe2/trade'
import { createAdjustedValue } from './adjusted-value'
import { createCurveBeside, withGuess } from './curve-beside'
import { closerSaid } from './closer-said'
import { createFoundBefore } from './found-before'
import { createKeptWorth } from './kept-worth'
import {
  AFTER_FAILURE_MS,
  canCheck,
  closerOne,
  isSame,
  KEEP_ITEM_MS,
  keepMs,
  keyOf,
  nameOf,
  triedAgainAt,
  whyNoSearch
} from './search-keys'
import { answersBy, createTradeAnswers, type Asking } from './trade-answer'
import { createTradeTurns, type NotAnswered, type TradeTurns } from './trade-turns'
import type { ValueOutside } from './value-outside'
export { KEEP_BASE_MS, KEEP_ITEM_MS } from './search-keys'
export { STOP_MS } from './trade-turns'

/** The person is already waiting for the first answer. */
const SECOND_WAITS_MS = 10_000

/** What the trade site says of a copied item: one search and one reading for each copy, and once more by
 *  itself when those did not say enough. One copy at a time, and nothing without one. */
export function createTradeValueDesk(
  outside: ValueOutside,
  /** Given when somebody else asks the site too. */
  turns: TradeTurns = createTradeTurns(outside)
) {
  const { league, now } = turns
  const { keep, known, retold } = createKeptWorth<CopiedWorth>(now)
  const curve = createCurveBeside(outside.curve, outside.inExalted)
  const answerTo = createTradeAnswers(turns, curve.seen)
  const { of: answerOf, note } = createFoundBefore(now)
  /** The first answer, when another copy came before the second search. */
  const half = createKeptWorth<Answer>(now)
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
    const until = triedAgainAt(turns)
    return keep(keyOf(of), { is: 'failed', until, search }, until - now())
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
      if (first.total + (second?.total ?? 0) === 0) {
        return nothing(of)
      }
      // The one that did find them.
      const search = first.total === 0 && next ? next.query : of.query
      return keep(keyOf(of), { is: 'no-price', search }, keepMs(of))
    }
    const isOnlyOne = next?.how === 'own' && second?.total === 0
    const lacks = whyUnsure(of, range, outside.inExalted, isOnlyOne)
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
    ...[of, first, next, second]: Parameters<typeof worthOf>
  ): Promise<CopiedWorth> => {
    note(of.query, first)
    if (next && second) {
      note(next.query, second)
    }
    const held = await curve.held(text, worthOf(of, first, next, second), [first, second])
    return retold(keyOf(of), heldByRareLine(held, next, second, outside.inExalted))
  }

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
    const inLine = (until: number): void => say({ is: 'queued', search, until })
    await turns.untilFree(signal, inLine)
    if (signal.aborted) {
      return null
    }
    say({ is: 'looking', search })
    const first = half.known(key) ?? (await answerTo(search, key, signal))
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
    // With a pause still to come, one search is all there is.
    if (turns.stopped() || turns.freeAt('search') - now() > SECOND_WAITS_MS) {
      return heldWorth(text, of, first, next)
    }
    await turns.untilFree(signal, inLine)
    say({ is: 'looking', search })
    const second = signal.aborted ? null : await answerTo(next.query, `${key} ${next.how}`, signal)
    if (!second) {
      half.keep(key, first, KEEP_ITEM_MS)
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
      let told: string | null = null
      let guess: Guess | null = null
      const say = (worth: CopiedWorth | null): void => {
        const key = worth && `${worth.is} ${'until' in worth ? worth.until : ''}`
        if (worth && !signal.aborted && key !== told) {
          told = key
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
      const turn = turns.inTurn('person', async () => {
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
      const second = await turns.inTurn('person', async () =>
        signal.aborted ? null : ask(text, next.of, signal, () => undefined)
      )
      return closerSaid(second, next.both)
    },
    ...createAdjustedValue({ outside, turns, refused, about, answerOf }),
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
