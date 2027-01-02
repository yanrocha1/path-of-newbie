import { headOfItem } from '../copied-item/item-text'
import { sameOne, sameRare, sameRareName } from '../copied-item/same-one'
import type { JewelSlot } from './own-pieces'

/** Why only the person can say which socket: what it does changes with the socket, every one has a jewel,
 *  the tree already has as many of it as the game allows, or one there has its name and other lines. */
export const JEWEL_ASKS = ['which-socket', 'full-sockets', 'limit', 'same-name'] as const
export type JewelAsk = (typeof JEWEL_ASKS)[number]

export type JewelPlace =
  /** `renew`: it is there, as it was before a change. */
  | { readonly is: 'already' | 'put' | 'renew'; readonly slot: JewelSlot }
  /** `among`: the only sockets that answer it. */
  | { readonly is: 'ask'; readonly why: JewelAsk; readonly among: readonly JewelSlot[] }
  | { readonly is: 'no-socket' }

/** How many the game lets somebody wear, and of which group when it is not of its own name: "1 Historic".
 *  Null when it says none. In Portuguese, the words were not seen in the game yet. */
function limitOf(text: string): { readonly most: number; readonly group: string | null } | null {
  const [, most, group] = /^(?:Limited to|Limitad[oa] a): (\d+)(?: (.+?))?\s*$/m.exec(text) ?? []
  return most === undefined ? null : { most: Number(most), group: group ?? null }
}

/** Each one of a group also has its word in a line of its own. */
const isOfGroup = (text: string, group: string): boolean =>
  limitOf(text)?.group === group || text.split(/\r?\n/).some((line) => line.trim() === group)

/** The game lets some wear several of the very same one, each in its socket. */
export const mayHaveMore = (text: string): boolean => (limitOf(text)?.most ?? 1) > 1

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
  const there = full.find((slot) => sameOne(textIn(slot)!, text))
  if (there !== undefined && !(isOneMore && mayHaveMore(text))) {
    return { is: 'already', slot: there }
  }
  if (sockets.length === 0) {
    return { is: 'no-socket' }
  }
  const before = full.find((slot) => sameRare(textIn(slot)!, text))
  if (before !== undefined) {
    return { is: 'renew', slot: before }
  }
  const [limit, { name, rarity }] = [limitOf(text), headOfItem(text)]
  const named = full.filter((slot) => headOfItem(textIn(slot)!).name === name)
  const group = limit?.group ?? null
  const counted = group === null ? named : full.filter((slot) => isOfGroup(textIn(slot)!, group))
  if (limit !== null && counted.length >= limit.most) {
    return { is: 'ask', why: 'limit', among: counted }
  }
  const empty = sockets.filter((slot) => !full.includes(slot))
  const [slot, another] = empty
  if (slot === undefined) {
    return { is: 'ask', why: 'full-sockets', among: sockets }
  }
  const twins = rarity === 'rare' ? named.filter((one) => sameRareName(textIn(one)!, text)) : named
  if (limit === null && twins.length > 0) {
    return { is: 'ask', why: 'same-name', among: [...twins, ...empty] }
  }
  return another !== undefined && (!isAllRead || DEPENDS.test(text))
    ? { is: 'ask', why: 'which-socket', among: empty }
    : { is: 'put', slot }
}
