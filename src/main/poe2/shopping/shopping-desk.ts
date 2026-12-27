import {
  balanceOf,
  brokenBy,
  isSetBegun,
  marked,
  openOfSet,
  withKnown,
  type Balance,
  type MarkRequest,
  type ShoppingList,
  type ShoppingPiece,
  type ShopPlace
} from '../../../shared/poe2/shopping'
import type { WornPiece } from '../../../shared/poe2/live'
import { headOfItem } from '../../../shared/poe2/copied-item'
import { knownStats } from '../build-tools/told-numbers'
import type { MeasureShopper, PutOn, Shopper } from './measure-shopper'
import type { ShoppingShelf } from './shopping-shelf'

const PATIENCE_MS = 25_000

export const balanceNow = ({ chosen, measured }: Shopper, goal: number): Balance | null =>
  balanceOf(knownStats(chosen, measured), goal)

/** Bought and not copied in the game yet: the app still counts the old piece there. */
export const toPutOn = (pieces: readonly ShoppingPiece[]): readonly PutOn[] =>
  pieces.flatMap(({ place, status, offer, isWorn }) =>
    status === 'bought' && offer && !isWorn ? [{ place, text: offer.text }] : []
  )

export const waitingToPutOn = (pieces: readonly ShoppingPiece[]): readonly PutOn[] =>
  pieces.flatMap(({ place, status, offer }) =>
    status === 'waiting' && offer ? [{ place, text: offer.text }] : []
  )

const nameOf = (text: string): string | null => headOfItem(text).name

/** The one place that changes the list of a build, whoever asks: the AI's tools and the buttons. */
export function shoppingDesk(of: {
  readonly shelf: ShoppingShelf
  readonly folder: () => Promise<string>
  readonly measure: MeasureShopper
  /** What the person said they wear, as the app keeps it. */
  readonly worn: () => Promise<readonly WornPiece[]>
  /** The person said that this offer is gone. */
  readonly gone?: (offer: string) => void
  readonly changed: (list: ShoppingList | null) => void
}) {
  const { shelf, folder, measure } = of
  let counting: AbortController | null = null

  async function change(
    alter: (list: ShoppingList | null) => ShoppingList | null,
    place: string
  ): Promise<ShoppingList | null> {
    const list = await shelf.change(alter, place)
    if (place === (await folder())) {
      of.changed(list)
    }
    return list
  }

  /** Which of the bought ones the person already has on, by what they copied. */
  async function seeWorn(place: string): Promise<ShoppingList | null> {
    const worn = await of.worn().catch(() => [])
    const textAt = (slot: string): string | null =>
      worn.find((one) => one.slot === slot)?.text ?? null
    return shelf.change((list) => {
      const isNew = list?.pieces.some(
        (one) => one.status === 'bought' && !one.isWorn && isOn(one, textAt(one.place))
      )
      return list && isNew
        ? withKnown(list, (one) =>
            one.status === 'bought' && isOn(one, textAt(one.place)) ? { isWorn: true } : {}
          )
        : list
    }, place)
  }

  const isOn = ({ wasOn, offer }: ShoppingPiece, text: string | null): boolean =>
    text !== null &&
    (text !== wasOn || (offer !== null && nameOf(text) !== null && nameOf(text) === offer.name))

  /** The whole count again, after a piece changed: what the character has, what they lack, and which of
   *  the new pieces they may already put on. Without the engine or the person, the list stays without it. */
  async function recount(
    place: string,
    signal: AbortSignal,
    /** The list is as it was when last counted: that count stands when this one fails. */
    isSame = false
  ): Promise<ShoppingList | null> {
    const list = await seeWorn(place)
    if (!list) {
      return null
    }
    const { goal, penalty, pieces } = list
    const bought = toPutOn(pieces)
    const count = async (
      put: readonly PutOn[],
      without: readonly ShopPlace[] = []
    ): Promise<Balance | null> =>
      balanceNow(await measure({ pieces: put, penalty, without }, signal), goal)
    // What the old ones there give goes with them: the ones to find have to bring it too.
    const open = isSetBegun(list) ? openOfSet(list).map(({ place: at }) => at) : []
    const may = new Map<string, boolean>()
    let balance: Balance | null = null
    try {
      balance = await count([...bought, ...waitingToPutOn(pieces)], open)
      const before = bought.length > 0 ? await count([]) : null
      for (const one of bought) {
        const alone = await count([one])
        if (before && alone) {
          may.set(one.place, brokenBy(before, alone).length === 0)
        }
      }
      // Together they may close what each one alone would break.
      const all = bought.length > 1 ? await count(bought) : null
      if (before && all && brokenBy(before, all).length === 0) {
        bought.forEach((one) => may.set(one.place, true))
      }
    } catch (error) {
      if (signal.aborted) {
        return list
      }
      console.warn('[poe2] the shopping was not counted again', error)
      if (isSame && list.balance) {
        return list
      }
    }
    return change(
      (now) =>
        // Another change came meanwhile, and its own count comes after this one.
        now && now.at === list.at
          ? {
              ...withKnown(now, ({ place: at, status }) =>
                status === 'bought' ? { mayWear: may.get(at) ?? null } : {}
              ),
              balance
            }
          : now,
      place
    )
  }

  /** The count that nobody waits for: a newer one takes its place. */
  function recountLater(place: string, isSame = false): void {
    counting?.abort()
    const mine = new AbortController()
    counting = mine
    const signal = AbortSignal.any([mine.signal, AbortSignal.timeout(PATIENCE_MS)])
    recount(place, signal, isSame).catch((error: unknown) =>
      console.error('[poe2] the shopping was not counted again', error)
    )
  }

  async function mark(request: MarkRequest, paid?: number): Promise<ShoppingList | null> {
    const place = await folder()
    const worn = await of.worn().catch(() => [])
    const wasOn = worn.find(({ slot }) => slot === request.place)?.text ?? null
    let isDone = false
    const list = await change((now) => {
      const after = now && marked(now, request, { paid, wasOn })
      isDone = Boolean(after)
      return after ? { ...after, at: Math.max(Date.now(), after.at + 1) } : now
    }, place)
    if (isDone && request.as === 'gone') {
      of.gone?.(request.offer)
    }
    if (isDone) {
      recountLater(place)
    }
    return list
  }

  return {
    folder,
    read: () => shelf.read(),
    change: async (
      alter: (list: ShoppingList | null) => ShoppingList | null,
      place: string
    ): Promise<ShoppingList | null> =>
      change((now) => {
        const after = alter(now)
        return after && after !== now
          ? { ...after, at: Math.max(Date.now(), (now?.at ?? 0) + 1) }
          : after
      }, place),
    mark,
    recount,
    /** They copied another piece in the game, or put another build on the screens. */
    look: async (): Promise<void> => {
      const place = await folder()
      const list = await shelf.read()
      of.changed(list)
      if (list?.pieces.some((one) => one.status === 'bought' && !one.isWorn)) {
        recountLater(place, true)
      }
    },
    /** What the screens open with. The app may have closed before the last count was done. */
    open: async (): Promise<ShoppingList | null> => {
      const place = await folder()
      const list = await shelf.read()
      if (list && !list.balance && list.pieces.length > 0) {
        recountLater(place, true)
      }
      return list
    }
  }
}
export type ShoppingDesk = ReturnType<typeof shoppingDesk>
