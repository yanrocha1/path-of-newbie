import type {
  AdjustedFound,
  CopiedAdjusting,
  ForSale
} from '../../../shared/poe2/copied-item/copied-item'
import {
  adjustableOf,
  adjustedSearch,
  adsFound,
  besideItsBest,
  chosenOf,
  firstToLetGo,
  fromAllBelow,
  rangeFound,
  shownLines,
  whyUnsure,
  withoutRefused,
  type Adjustable,
  type AdjustChosen,
  type AdjustedWorth,
  type AdjustLine,
  type Answer,
  type CopiedWorth,
  type TradeQuery,
  type ValueSearch
} from '../../../shared/poe2/trade'
import { linesOfItem } from '../../../shared/poe2/trade/copied-lines'
import { createKeptWorth } from './kept-worth'
import { KEEP_ITEM_MS, keyOf, triedAgainAt } from './search-keys'
import { createTradeAnswers } from './trade-answer'
import type { TradeTurns } from './trade-turns'
import type { ValueOutside } from './value-outside'

/** The value with the lines the person chose. It waits its turn and is kept like the app's own, and teaches
 *  the app nothing. */
export function createAdjustedValue(desk: {
  readonly outside: ValueOutside
  readonly turns: TradeTurns
  /** The filters the site does not take: read here, and never added to. */
  readonly refused: ReadonlySet<string>
  readonly about: () => Parameters<typeof rangeFound>[3]
  /** What a search of the app's own value brought, a short while ago. */
  readonly answerOf: (query: TradeQuery) => Answer | null
}) {
  const { outside, turns, refused, about, answerOf } = desk
  const { now } = turns
  /** What the site said, and nothing of the item: another one may make the same search. */
  const { keep, known } = createKeptWorth<Answer | Extract<CopiedAdjusting, { is: 'failed' }>>(now)
  /** What is read is not kept for the curve. */
  const answerToChoice = createTradeAnswers(turns)

  /** Nothing of it changes what is known of the item, nor which filters the app goes without. */
  function adjustedWorth(of: ValueSearch, first: Answer): AdjustedWorth {
    const { query: search } = of
    const range = first.total > 0 ? rangeFound(of, first, outside.inExalted, about()) : null
    const lacks = range && whyUnsure(of, range, outside.inExalted)
    return lacks
      ? { is: 'unsure', search, lacks }
      : (range ?? (first.total > 0 ? { is: 'no-price', search } : { is: 'none', search }))
  }

  function besideThePiece(worth: AdjustedWorth, text: string): AdjustedWorth {
    const item = worth.is === 'range' ? linesOfItem(text) : null
    return item && worth.is === 'range' ? besideItsBest(worth, item, outside.inExalted) : worth
  }

  function foundOf(
    { total, listed }: Answer,
    of: ValueSearch,
    adjustable: Adjustable,
    chose: readonly AdjustChosen[],
    text: string
  ): AdjustedFound {
    const worth = besideThePiece(adjustedWorth(of, { total, listed }), text)
    const tryWithout = total === 0 ? firstToLetGo(adjustable, chose) : null
    return {
      worth: fromAllBelow(worth, adjustable, listed),
      chose,
      total,
      ads: adsFound(adjustable, chose, listed, outside.inExalted),
      ...(tryWithout !== null && { tryWithout })
    }
  }

  return {
    /** The lines of an item, for the person to choose. The site is asked nothing. */
    async linesOf(
      text: string,
      missed?: readonly string[],
      countedIn?: TradeQuery
    ): Promise<readonly AdjustLine[] | null> {
      const adjustable = await adjustableOf(text, outside, missed, countedIn)
      return adjustable && shownLines(adjustable)
    },
    /** What is for sale in the search the app's value came from. The site is asked nothing: null when that is
     *  not known any more. */
    async forSaleOf(
      text: string,
      worth: CopiedWorth | undefined,
      missed?: readonly string[]
    ): Promise<ForSale | 'no-lines' | null> {
      const own = await adjustableOf(text, outside, missed)
      if (!own) {
        return 'no-lines'
      }
      const told = worth && 'search' in worth ? worth.search : null
      // Never the list of another search than the one that is told: better none.
      const query = told ?? withoutRefused(own.of, refused)?.query
      const answer = query && answerOf(query)
      const adjustable = answer && (await adjustableOf(text, outside, missed, query))
      if (!adjustable) {
        return null
      }
      const { total, listed } = answer
      const counted = adjustable.lines.filter((line) => line.counted && !line.cannot)
      const chose = chosenOf(adjustable, counted) ?? []
      const tryWithout = total === 0 ? firstToLetGo(adjustable, chose) : null
      return {
        chose,
        total,
        // That search asks for some of its lines, and not always for all of them.
        ads: adsFound(adjustable, chose, listed, outside.inExalted, true),
        ...(tryWithout !== null && { tryWithout })
      }
    },
    /** One search and one reading with the lines the person chose, for each press. The same choice again is
     *  answered by what was kept. `say`: why it waits. Null when given up, or when the choice is not of it. */
    async adjusted(
      text: string,
      choice: unknown,
      signal: AbortSignal,
      say: (now: CopiedAdjusting) => void,
      missed?: readonly string[]
    ): Promise<AdjustedFound | CopiedAdjusting | null> {
      const adjustable = await adjustableOf(text, outside, missed)
      const chose = adjustable && chosenOf(adjustable, choice)
      const of = chose && withoutRefused(adjustedSearch(adjustable, chose), refused)
      if (!of) {
        return null
      }
      const key = `adjusted ${keyOf(of)}`
      return turns.inTurn('person', async () => {
        const again = known(key)
        if (again) {
          return 'is' in again ? again : foundOf(again, of, adjustable, chose, text)
        }
        if (turns.isBad(of.query)) {
          return { is: 'failed', why: 'bad-search' }
        }
        const held = turns.held()
        if (held) {
          return held
        }
        await turns.untilFree(signal, (until) => say({ is: 'queued', until }))
        if (signal.aborted) {
          return null
        }
        say({ is: 'looking' })
        const first = await answerToChoice(of.query, key, signal)
        if (!first) {
          return null
        }
        if (!('is' in first)) {
          keep(key, first, KEEP_ITEM_MS)
          return foundOf(first, of, adjustable, chose, text)
        }
        if (first.is === 'failed') {
          if (first.badSearch) {
            return { is: 'failed', why: 'bad-search' }
          }
          const until = triedAgainAt(turns, first.isDown)
          const failed = {
            is: 'failed',
            until,
            ...(first.isDown && { why: 'lost' as const })
          } as const
          keep(key, failed, until - now())
          return failed
        }
        return first
      })
    }
  }
}
