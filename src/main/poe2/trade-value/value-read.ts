import {
  asBeforeSecond,
  closerLook,
  closerSearch,
  heldByRareLine,
  rangeFound,
  secondSearch,
  toDoWithout,
  whyUnsure,
  withoutRefused,
  worthOfBoth,
  type Answer,
  type Checkable,
  type CopiedWorth,
  type Second,
  type ValueSearch
} from '../../../shared/poe2/trade'
import type { createCurveBeside } from './curve-beside'
import type { createKeptWorth } from './kept-worth'
import {
  canCheck,
  closerOne,
  isSame,
  KEEP_ITEM_MS,
  keepMs,
  keyOf,
  nameOf,
  triedAgainAt
} from './search-keys'
import type { NotAnswered, TradeTurns } from './trade-turns'
import type { ValueOutside } from './value-outside'

/** The first answer, and the search that is still to be made. */
export type Begun = { readonly first: Answer; readonly next: Second }

type Of = {
  readonly outside: ValueOutside
  readonly turns: TradeTurns
  /** The filters the site does not take, until the app is closed. */
  readonly refused: Set<string>
  readonly kept: ReturnType<typeof createKeptWorth<CopiedWorth>>
  readonly curve: ReturnType<typeof createCurveBeside>
  readonly note: (search: ValueSearch['query'], answer: Answer) => void
}

/** What the answers of the site say of the item, and what of it is kept. Asks nothing. */
export function createValueRead({ outside, turns, refused, kept, curve, note }: Of) {
  const { league, now } = turns
  const { keep, known, retold } = kept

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
      return { is: 'failed', why: names.length > 0 ? 'try-without' : 'bad-search', search }
    }
    const until = triedAgainAt(turns, wrong.isDown)
    return keep(
      keyOf(of),
      { is: 'failed', until, search, ...(wrong.isDown && { why: 'lost' }) },
      until - now()
    )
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
      return keep(keyOf(of), { is: 'unsure', search: range.search, lacks }, keepMs(of))
    }
    return keep(
      keyOf(of),
      { ...range, ...(second === null && canCheck(of, range.total)) },
      keepMs(of)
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

  /** What the first answer alone says: never the last word, nor kept as if it were. Null when it gives no
   *  price. */
  async function beforeSecond(
    text: string,
    of: ValueSearch,
    { first }: Begun
  ): Promise<CopiedWorth | null> {
    note(of.query, first)
    const range = first.total > 0 ? rangeFound(of, first, outside.inExalted, about()) : null
    if (!range || whyUnsure(of, range, outside.inExalted)) {
      return null
    }
    const held = await curve.held(text, range, [first])
    return held.is === 'range' ? asBeforeSecond(held) : null
  }

  const secondKey = (of: ValueSearch, { next }: Begun): ValueSearch => ({
    ...of,
    query: next.query
  })

  /** The second search was not made: what the first one said, and only without a price of it, why. */
  const without = async (
    text: string,
    of: ValueSearch,
    begun: Begun,
    wrong: CopiedWorth
  ): Promise<CopiedWorth> => (await beforeSecond(text, of, begun)) ?? wrong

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

  return {
    about,
    notAnswered,
    secondOf,
    heldWorth,
    beforeSecond,
    secondKey,
    without,
    closerOf
  }
}
