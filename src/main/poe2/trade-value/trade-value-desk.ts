import type { CopiedCloser } from '../../../shared/poe2/copied-item/copied-item'
import type { Paid } from '../../../shared/poe2/shopping/paid-for'
import {
  searchOfItem,
  withoutRefused,
  type Answer,
  type Checkable,
  type CopiedWorth,
  type Guess,
  type ValueSearch
} from '../../../shared/poe2/trade'
import { createAdjustedValue } from './adjusted-value'
import { createCurveBeside, withGuess } from './curve-beside'
import { closerSaid } from './closer-said'
import { createFoundBefore } from './found-before'
import { createKeptWorth } from './kept-worth'
import { KEEP_ITEM_MS, keyOf, nameOf, whyNoSearch } from './search-keys'
import { answersBy, createTradeAnswers, type Asking } from './trade-answer'
import { createTradeTurns, type NotAnswered, type TradeTurns } from './trade-turns'
import type { ValueOutside } from './value-outside'
import { createValueRead, type Begun } from './value-read'
export { KEEP_BASE_MS, KEEP_ITEM_MS } from './search-keys'
export { STOP_MS } from './trade-turns'

/** Up to this the person waits for both answers. Longer, they read what the first one says meanwhile. */
const SECOND_IS_SOON_MS = 5_000
/** Up to this it keeps its turn. Longer, what the person asks meanwhile goes ahead of it. */
const SECOND_KEEPS_TURN_MS = 10_000
const sayNothing = (): void => undefined
const isHalf = (worth: CopiedWorth): boolean => worth.is === 'range' && worth.why === 'one-search'

/** What the trade site says of a copied item: one search and one reading for each copy, and once more by
 *  itself when those did not say enough. One copy at a time, and nothing without one. */
export function createTradeValueDesk(
  outside: ValueOutside,
  /** Given when somebody else asks the site too. */
  turns: TradeTurns = createTradeTurns(outside)
) {
  const { now } = turns
  const kept = createKeptWorth<CopiedWorth>(now)
  const { known } = kept
  const curve = createCurveBeside(outside.curve, outside.inExalted)
  const answerTo = createTradeAnswers(turns, curve.seen)
  const { of: answerOf, note } = createFoundBefore(now)
  /** The first answer, until the second search of the item is made. */
  const half = createKeptWorth<Answer>(now)
  /** How many copies are being looked for, or waiting for their turn. */
  let waiting = 0

  /** The filters the site does not take, until the app is closed. */
  const refused = new Set<string>()
  const { about, notAnswered, secondOf, heldWorth, beforeSecond, secondKey, without, closerOf } =
    createValueRead({ outside, turns, refused, kept, curve, note })

  async function searchFor(text: string, missed?: readonly string[]): Promise<ValueSearch | null> {
    const search = await searchOfItem(text, outside, missed)
    return search && !refused.has(nameOf(search)) ? withoutRefused(search, refused) : null
  }

  /** Its turn came, and the site may be asked within seconds. Null when given up. */
  async function askSecond(
    text: string,
    of: ValueSearch,
    begun: Begun,
    signal: AbortSignal,
    say: (worth: CopiedWorth) => void
  ): Promise<CopiedWorth | null> {
    const { first, next } = begun
    const { query: search } = of
    await turns.untilFree(signal, (until) => say({ is: 'queued', search, until }))
    if (signal.aborted) {
      return null
    }
    say({ is: 'looking', search })
    const second = await answerTo(next.query, `${keyOf(of)} ${next.how}`, signal)
    if (!second) {
      return null
    }
    return 'is' in second
      ? without(text, of, begun, notAnswered(secondKey(of, begun), second))
      : heldWorth(text, of, first, next, second)
  }

  /** In line for as long as the person has the item, and out of the way of what they ask meanwhile. */
  async function whenFree(
    text: string,
    of: ValueSearch,
    begun: Begun,
    signal: AbortSignal,
    say: (worth: CopiedWorth) => void
  ): Promise<CopiedWorth | null> {
    const { query: search } = of
    const before = await beforeSecond(text, of, begun)
    if (before) {
      say(before)
    }
    const meanwhile = before ? sayNothing : say
    while (!signal.aborted) {
      const stopped = turns.stopped()
      if (stopped) {
        return before ?? { ...stopped, search }
      }
      const until = turns.freeAt('search', 'person')
      if (until > now()) {
        meanwhile({ is: 'queued', search, until })
        await turns.rest(until - now(), signal)
        continue
      }
      const came = await turns.inTurn('person', async () =>
        signal.aborted || turns.freeAt('search') > now()
          ? null
          : { worth: await askSecond(text, of, begun, signal, meanwhile) }
      )
      if (came) {
        return came.worth
      }
    }
    return null
  }

  async function ask(
    text: string,
    of: ValueSearch,
    signal: AbortSignal,
    say: (worth: CopiedWorth) => void
  ): Promise<CopiedWorth | Begun | null> {
    const { query: search } = of
    const key = keyOf(of)
    const again = known(key)
    if (again) {
      return again
    }
    if (turns.isBad(search)) {
      return notAnswered(of, { is: 'failed', badSearch: true })
    }
    let first: Answer | NotAnswered | null = half.known(key)
    if (!first) {
      const held = turns.held()
      if (held) {
        return { ...held, search }
      }
      await turns.untilFree(signal, (until) => say({ is: 'queued', search, until }))
      if (signal.aborted) {
        return null
      }
      say({ is: 'looking', search })
      first = await answerTo(search, key, signal)
    }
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
    const begun = { first, next }
    half.keep(key, first, KEEP_ITEM_MS)
    // It failed just now, and is not asked again yet.
    const failed = known(keyOf(secondKey(of, begun)))
    if (failed?.is === 'failed') {
      return without(text, of, begun, failed)
    }
    const left = turns.freeAt('search') - now()
    if (signal.aborted || turns.stopped() || left > SECOND_KEEPS_TURN_MS) {
      return begun
    }
    const before = left > SECOND_IS_SOON_MS ? await beforeSecond(text, of, begun) : null
    if (before) {
      say(before)
    }
    return askSecond(text, of, begun, signal, before ? sayNothing : say)
  }

  /** Both searches, each in its turn. */
  async function askBoth(
    text: string,
    of: ValueSearch,
    signal: AbortSignal,
    say: (worth: CopiedWorth) => void
  ): Promise<CopiedWorth | null> {
    waiting += 1
    const came = await turns
      .inTurn('person', async () => (signal.aborted ? null : ask(text, of, signal, say)))
      .finally(() => {
        waiting -= 1
      })
    return came && 'first' in came ? whenFree(text, of, came, signal, say) : came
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
        // The value is told again when it gets better.
        const key =
          worth?.is === 'range'
            ? JSON.stringify(worth)
            : worth && `${worth.is} ${'until' in worth ? worth.until : ''}`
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
      await askBoth(text, search, signal, say)
        .then(say)
        .catch((error: unknown) => {
          console.error('[poe2] the value of the copied item was not found', error)
          say({ is: 'failed', search: query })
        })
        .finally(curve.keepSeen)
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
      const second = await askBoth(text, next.of, signal, sayNothing)
      // With half of an answer there is nothing to put beside the first.
      const { query } = next.of
      const said: CopiedWorth | null =
        second && isHalf(second)
          ? { ...(turns.stopped() ?? { is: 'failed' }), search: query }
          : second
      return closerSaid(said, next.both)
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
        const first = half.known(keyOf(of)) ?? (await answerBy(of.query))
        if ('is' in first) {
          return notAnswered(of, first)
        }
        const next = secondOf(of, first)
        if (!next) {
          return heldWorth(text, of, first, null)
        }
        const begun = { first, next }
        half.keep(keyOf(of), first, KEEP_ITEM_MS)
        const failed = known(keyOf(secondKey(of, begun)))
        if (failed?.is === 'failed') {
          return without(text, of, begun, failed)
        }
        const second = await answerBy(next.query)
        return 'is' in second
          ? without(text, of, begun, notAnswered(secondKey(of, begun), second))
          : heldWorth(text, of, first, next, second)
      }
      const answerBy = answersBy(by)
      const first = search && (await look(search))
      const next =
        isCloser && (first?.is === 'range' || first?.is === 'none') && closerOf(search!, first)
      if (!next) {
        return first
      }
      const second = await look(next.of)
      if (isHalf(second)) {
        return first
      }
      return second.is === 'range' || second.is === 'none' ? next.both(second) : second
    }
  }
}

export type TradeValueDesk = ReturnType<typeof createTradeValueDesk>
