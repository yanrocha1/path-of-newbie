import { headOfItem, sameItem } from '../copied-item/item-text'
import type { JewelSlot } from './own-pieces'

/** Why only the person can say which socket: what it does changes with the socket, every one has a jewel,
 *  or the tree already has as many of it as the game allows. */
export const JEWEL_ASKS = ['which-socket', 'full-sockets', 'limit'] as const
export type JewelAsk = (typeof JEWEL_ASKS)[number]

export type JewelPlace =
  | { readonly is: 'already' | 'put'; readonly slot: JewelSlot }
  /** `among`: the only sockets that answer it. */
  | { readonly is: 'ask'; readonly why: JewelAsk; readonly among: readonly JewelSlot[] }
  | { readonly is: 'no-socket' }

/** How many of the same the game lets somebody wear; null when it says none. */
const limitOf = (text: string): number | null => {
  const [, most] = /^(?:Limited to|Limitad[oa] a): (\d+)/m.exec(text) ?? []
  return most === undefined ? null : Number(most)
}

/** The game lets some wear several of the very same one, each in its socket. */
export const mayHaveMore = (text: string): boolean => (limitOf(text) ?? 1) > 1

/** What it does is of the passives around its socket, or of the way to it. */
const DEPENDS = /(?<!light )\bradius\b|\braio\b(?! de luz)|\bconnected\b|\bconectad[oa]s?\b/i

/** Where a jewel the person uses goes. `sockets`: those they have in their own tree, and none of the
 *  build's. */
export function placeOfJewel(of: {
  readonly text: string
  /** The app knows every line of it. */
  readonly isAllRead: boolean
  readonly sockets: readonly JewelSlot[]
  readonly textIn: (slot: JewelSlot) => string | undefined
  /** They say they have one more with the very same words. */
  readonly isOneMore?: boolean
}): JewelPlace {
  const { text, isAllRead, sockets, textIn, isOneMore = false } = of
  const full = sockets.filter((slot) => textIn(slot) !== undefined)
  const there = full.find((slot) => sameItem(textIn(slot)!, text))
  if (there !== undefined && !(isOneMore && mayHaveMore(text))) {
    return { is: 'already', slot: there }
  }
  if (sockets.length === 0) {
    return { is: 'no-socket' }
  }
  const [most, { name }] = [limitOf(text), headOfItem(text)]
  const equals = full.filter((slot) => headOfItem(textIn(slot)!).name === name)
  if (most !== null && equals.length >= most) {
    return { is: 'ask', why: 'limit', among: equals }
  }
  const empty = sockets.filter((slot) => !full.includes(slot))
  const [slot, another] = empty
  if (slot === undefined) {
    return { is: 'ask', why: 'full-sockets', among: sockets }
  }
  return another !== undefined && (!isAllRead || DEPENDS.test(text))
    ? { is: 'ask', why: 'which-socket', among: empty }
    : { is: 'put', slot }
}
