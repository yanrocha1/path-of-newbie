import {
  inItsWords,
  NO_VALUES,
  withValueOf,
  type CopiedItemCard,
  type LastValue,
  type LastValuesState
} from '../../../shared/poe2/copied-item'
import type { ItemPrice } from '../../../shared/poe2/prices'
import { CURRENT_TRADE_LEAGUE, type CopiedWorth } from '../../../shared/poe2/trade'
import type { WorthOf } from './asking-worth'
import { eraseLastValues, readSavedValues, saveLastValues } from './last-values-file'

/** The last items that had a value or serve another build, also in the next start. It only looks for one again when the
 *  person presses it. */
export function createLastValues(outside: {
  readonly folder: () => string
  readonly asksSite: () => boolean
  /** Null in a version that never asks the site. */
  readonly worthOf: WorthOf | null
  /** From our own file. */
  readonly priceOf: (card: Pick<CopiedItemCard, 'head' | 'text'>) => ItemPrice | null
  /** A unique with nothing that changes from one to the other. */
  readonly isFixed?: (text: string) => boolean
  /** What was kept of the ads the values came from. */
  readonly forgetSeen?: () => Promise<void>
  readonly changed: () => void
  readonly now?: () => number
}) {
  const now = outside.now ?? Date.now
  let { values, again } = NO_VALUES
  let search: AbortController | null = null
  /** Forgotten while it is still on the screen: what comes of it later is not kept either. */
  let forgotten: string | null = null
  let shown: string | null = null
  let saving: Promise<unknown> = Promise.resolve()

  /** One write at a time. */
  function inTurn<T>(write: () => Promise<T>): Promise<T> {
    const turn = saving.then(write)
    saving = turn.catch(() => {})
    return turn
  }

  function set(next: Partial<LastValuesState>): void {
    const isNew = next.values !== undefined && next.values !== values
    values = next.values ?? values
    again = next.again === undefined ? again : next.again
    outside.changed()
    if (isNew) {
      const kept = values
      inTurn(() => saveLastValues(outside.folder(), kept)).catch((error: NodeJS.ErrnoException) =>
        console.error('[poe2] the last values were not kept', error.code)
      )
    }
  }

  function stop(): void {
    search?.abort()
    search = null
    if (again) {
      set({ again: null })
    }
  }

  function take(card: CopiedItemCard): void {
    const next = card.id === forgotten ? values : withValueOf(values, card, now())
    if (next !== values) {
      set({ values: next })
    }
  }

  const change = (id: string, to: (one: LastValue) => LastValue): readonly LastValue[] =>
    values.map((one) => (one.card.id === id ? to(one) : one))

  return {
    state: (): LastValuesState => ({ values, again }),
    async load(): Promise<void> {
      values = await readSavedValues(outside.folder())
    },
    note(card: CopiedItemCard | null): void {
      shown = card?.id ?? null
      if (card) {
        take(card)
      }
    },
    /** Something more of an item whose card is gone. */
    noteLate: take,
    async searchAgain(id: string): Promise<void> {
      const { worthOf } = outside
      const one = values.find(({ card }) => card.id === id)
      const isBusy = again?.busy === true && again.id === id
      if (!one || !worthOf || !outside.asksSite() || isBusy) {
        return
      }
      // A search of another league would answer for an item that is not in this one.
      if (one.league !== CURRENT_TRADE_LEAGUE) {
        return
      }
      search?.abort()
      // What always is the same has its whole answer in the file.
      const isAsked = one.card.head.rarity === 'unique' && !outside.isFixed?.(one.card.text)
      const listed = isAsked ? null : outside.priceOf(one.card)
      if (listed?.is === 'price') {
        const { league } = listed
        const next = change(id, (old) => ({
          card: { ...old.card, price: listed },
          at: now(),
          league
        }))
        set({ values: next, again: null })
        return
      }
      const { signal } = (search = new AbortController())
      set({ again: { id, busy: true, worth: null } })
      const tell = (told: CopiedWorth): void => {
        if (signal.aborted) {
          return
        }
        const worth = inItsWords(told, one.card.wording)
        if (worth.is === 'range') {
          const { at, league } = worth
          const next = change(id, (old) => ({ card: { ...old.card, worth }, at, league }))
          set({ values: next, again: null })
        } else {
          set({ again: { id, busy: true, worth } })
        }
      }
      await worthOf(one.card.text, signal, tell, one.card.missed).catch((error: unknown) =>
        console.error('[poe2] the value was not looked for', error)
      )
      if (signal.aborted || again?.id !== id) {
        return
      }
      // The site has nothing better, so the average of its name is what can be new.
      const price = one.card.worth ? null : outside.priceOf(one.card)
      if (price?.is === 'price') {
        const { league } = price
        const next = change(id, (old) => ({ card: { ...old.card, price }, at: now(), league }))
        set({ values: next, again: again.worth && { ...again, busy: false } })
      } else {
        set({ again: { ...again, busy: false } })
      }
    },
    /** The person no longer wants the site asked. */
    stop,
    /** False when they may still be on the disk. */
    async forget(): Promise<boolean> {
      search?.abort()
      search = null
      forgotten = shown
      values = []
      again = null
      outside.changed()
      try {
        await Promise.all([inTurn(() => eraseLastValues(outside.folder())), outside.forgetSeen?.()])
        return true
      } catch (error) {
        console.error('[poe2] the last values were not erased', (error as { code?: string }).code)
        return false
      }
    }
  }
}
