import itemKinds from '../build/item-types.json'
import { pictureKeyOrNull, type PictureKey } from '../game-pictures'
import { ITEM_SLOTS, type ItemSlot } from '../highlight-targets'
import { fields, oneOf, words, wordsOrNull } from './fields'
import { readTipView, type TipView } from './tip-view'

const NAME = 80
const LINE = 200
const KINDS = Object.keys(itemKinds) as (keyof typeof itemKinds)[]

/** `other`: the person's piece is not yet the one the build names there. */
export const PLAYING_MARKS = ['swap', 'ok', 'good', 'other'] as const
export type PlayingMark = (typeof PLAYING_MARKS)[number]
const RARITIES = ['normal', 'magic', 'rare', 'unique'] as const

export type PlayingPiece = {
  readonly slot: ItemSlot
  readonly place: string
  /** Null in an empty place. */
  readonly name: string | null
  /** What the author's words ask for in a place the file names no piece in. */
  readonly wanted?: string
  readonly kind: keyof typeof itemKinds | null
  readonly rarity: (typeof RARITIES)[number] | null
  /** The name of our drawing of this very piece. */
  readonly image: string | null
  /** The game's own, when the app has none. */
  readonly picture?: PictureKey | null
  /** Null while the check-up has not answered. */
  readonly mark: PlayingMark | null
  readonly why: string | null
  /** The app writes it: the window has none of the game's records. */
  readonly tip: TipView | null
}

export function readPiece(raw: unknown): PlayingPiece | null {
  const from = fields(raw, 'piece')
  const slot = oneOf(ITEM_SLOTS, from.slot)
  const picture = pictureKeyOrNull(from.picture)
  const wanted = wordsOrNull(from.wanted, NAME)
  return (
    slot && {
      slot,
      place: words(from.place, NAME),
      name: wordsOrNull(from.name, NAME),
      kind: oneOf(KINDS, from.kind),
      rarity: oneOf(RARITIES, from.rarity),
      image: wordsOrNull(from.image, NAME),
      mark: oneOf(PLAYING_MARKS, from.mark),
      why: wordsOrNull(from.why, LINE),
      tip: readTipView(from.tip),
      ...(picture && { picture }),
      ...(wanted && { wanted })
    }
  )
}
