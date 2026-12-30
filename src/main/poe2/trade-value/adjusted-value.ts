import type { CopiedAdjusting } from '../../../shared/poe2/copied-item/copied-item'
import {
  adjustableOf,
  adjustedSearch,
  besideItsBest,
  chosenOf,
  rangeFound,
  shownLines,
  whyUnsure,
  withoutRefused,
  type AdjustChosen,
  type AdjustedWorth,
  type AdjustLine,
  type Answer,
  type TradeQuery,
  type ValueSearch
} from '../../../shared/poe2/trade'
import { linesOfItem } from '../../../shared/poe2/trade/copied-lines'
import type { createKeptWorth } from './kept-worth'
import { AFTER_FAILURE_MS, KEEP_ITEM_MS, keyOf } from './search-keys'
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
  readonly kept: Pick<ReturnType<typeof createKeptWorth>, 'keep' | 'known'>
  readonly about: () => Parameters<typeof rangeFound>[3]
}) {
  const { outside, turns, refused, about } = desk
  const { keep, known } = desk.kept
  const { now, wait } = turns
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

  /** Of the item and not of the search, so it is never kept: another item may make the same search. */
  function besideThePiece(worth: AdjustedWorth, text: string): AdjustedWorth {
    const item = worth.is === 'range' ? linesOfItem(text) : null
    return item && worth.is === 'range' ? besideItsBest(worth, item, outside.inExalted) : worth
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
    /** One search and one reading with the lines the person chose, for each press. The same choice again is
     *  answered by what was kept. `say`: why it waits. Null when given up, or when the choice is not of it. */
    async adjusted(
      text: string,
      choice: unknown,
      signal: AbortSignal,
      say: (now: CopiedAdjusting) => void,
      missed?: readonly string[]
    ): Promise<{ worth: AdjustedWorth; chose: readonly AdjustChosen[] } | CopiedAdjusting | null> {
      const adjustable = await adjustableOf(text, outside, missed)
      const chose = adjustable && chosenOf(adjustable, choice)
      const of = chose && withoutRefused(adjustedSearch(adjustable, chose), refused)
      if (!of) {
        return null
      }
      const key = `adjusted ${keyOf(of)}`
      return turns.inTurn('copied', async () => {
        const again = known(key)
        if (again) {
          return again.is === 'failed'
            ? { is: 'failed' }
            : { worth: besideThePiece(again as AdjustedWorth, text), chose }
        }
        const held = turns.held()
        if (held) {
          return held
        }
        const until = turns.freeAt('search')
        if (until > now()) {
          say({ is: 'queued', until })
          await wait(until - now())
        }
        if (signal.aborted) {
          return null
        }
        say({ is: 'looking' })
        const first = await answerToChoice(of.query, key, signal)
        if (!first) {
          return null
        }
        if (!('is' in first)) {
          const worth = adjustedWorth(of, first)
          keep(key, worth, KEEP_ITEM_MS)
          return { worth: besideThePiece(worth, text), chose }
        }
        if (first.is === 'failed') {
          keep(key, { is: 'failed', search: of.query }, AFTER_FAILURE_MS)
          return { is: 'failed' }
        }
        return first
      })
    }
  }
}
