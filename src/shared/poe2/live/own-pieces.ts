import type { CopiedHead, CopiedKind } from '../copied-item'

/** The places of the character, by the engine's names. The jewels are apart, each in a socket of the
 *  tree: the game's text of one does not say in which. */
export const OWN_SLOTS = [
  'Weapon 1',
  'Weapon 2',
  'Helmet',
  'Body Armour',
  'Gloves',
  'Boots',
  'Belt',
  'Amulet',
  'Ring 1',
  'Ring 2',
  'Flask 1',
  'Flask 2',
  'Charm 1',
  'Charm 2',
  'Charm 3',
  'Weapon 1 Swap',
  'Weapon 2 Swap'
] as const
export type OwnSlot = (typeof OWN_SLOTS)[number]
/** A socket of the passive tree, by its point, as the engine calls it. */
export type JewelSlot = `Jewel ${number}`
export type OwnPlace = OwnSlot | JewelSlot

/** What a change left in a place: a piece, or nothing. Its Undo names it, so it never takes back another. */
export type LastPut = { readonly slot: OwnPlace; readonly text: string | null }

export const jewelSlot = (socket: number): JewelSlot => `Jewel ${socket}`

/** The point of the tree the jewel is in; null for any other place. */
export function socketOf(slot: unknown): number | null {
  const [, id] = (typeof slot === 'string' && /^Jewel ([1-9]\d{0,8})$/.exec(slot)) || []
  return id === undefined ? null : Number(id)
}
export const isJewelSlot = (slot: unknown): slot is JewelSlot => socketOf(slot) !== null
export const isOwnSlot = (slot: unknown): slot is OwnSlot => OWN_SLOTS.some((one) => one === slot)

/** Every place with something in it, always in the same order. */
export const placesIn = (
  texts: Partial<Readonly<Record<OwnPlace, unknown>>>
): readonly OwnPlace[] => [
  ...OWN_SLOTS.filter((slot) => texts[slot] !== undefined),
  ...Object.keys(texts)
    .filter(isJewelSlot)
    .filter((slot) => texts[slot] !== undefined)
    .toSorted((a, b) => socketOf(a)! - socketOf(b)!)
]

const EITHER_HAND: readonly OwnSlot[] = ['Weapon 1', 'Weapon 2', 'Weapon 1 Swap', 'Weapon 2 Swap']
const OFF_HAND: readonly OwnSlot[] = ['Weapon 2', 'Weapon 2 Swap']
const MAIN_HAND: readonly OwnSlot[] = ['Weapon 1', 'Weapon 1 Swap']

const PLACES: Readonly<Record<CopiedKind, readonly OwnSlot[]>> = {
  ring: ['Ring 1', 'Ring 2'],
  amulet: ['Amulet'],
  belt: ['Belt'],
  body: ['Body Armour'],
  helmet: ['Helmet'],
  gloves: ['Gloves'],
  boots: ['Boots'],
  shield: OFF_HAND,
  buckler: OFF_HAND,
  focus: OFF_HAND,
  quiver: OFF_HAND,
  wand: EITHER_HAND,
  sceptre: EITHER_HAND,
  mace: EITHER_HAND,
  axe: EITHER_HAND,
  sword: EITHER_HAND,
  spear: EITHER_HAND,
  flail: EITHER_HAND,
  claw: EITHER_HAND,
  dagger: EITHER_HAND,
  // One rare passive lets these be held in one hand.
  twoHandMace: EITHER_HAND,
  twoHandAxe: EITHER_HAND,
  twoHandSword: EITHER_HAND,
  staff: MAIN_HAND,
  quarterstaff: MAIN_HAND,
  bow: MAIN_HAND,
  crossbow: MAIN_HAND,
  talisman: MAIN_HAND,
  lifeFlask: ['Flask 1'],
  manaFlask: ['Flask 2'],
  charm: ['Charm 1', 'Charm 2', 'Charm 3'],
  jewel: [],
  trap: [],
  fishingRod: []
}

/** Where a copied item may be worn. Empty when the app cannot tell or keeps none of its kind. */
export function placesFor(kind: CopiedKind | null): readonly OwnSlot[] {
  return kind ? PLACES[kind] : []
}

/** The first set of weapons is the one people mean. */
export const usualPlaces = (kind: CopiedKind | null): readonly OwnSlot[] =>
  placesFor(kind).filter((slot) => !slot.endsWith('Swap'))

const ONLY_BESIDE: Partial<Record<CopiedKind, readonly CopiedKind[]>> = {
  bow: ['quiver', 'wand'],
  staff: ['focus'],
  talisman: ['sceptre'],
  quarterstaff: [],
  crossbow: []
}

/** Whether the two hands can hold these, with any passive the game has for it. */
export function canHoldTogether(main: CopiedKind | null, other: CopiedKind | null): boolean {
  if (!main || !other) {
    return true
  }
  return ONLY_BESIDE[main]?.includes(other) ?? other !== 'quiver'
}

export type WornPiece<Place extends OwnPlace = OwnPlace> = {
  readonly slot: Place
  readonly text: string
}

/** A weapon that goes to another hand and leaves its place empty. */
export type WeaponPass = WornPiece<OwnSlot> & { readonly to: OwnSlot }

/** Without the jewels, which say nothing of what is on the body. */
export const onBody = (pieces: readonly WornPiece[]): readonly WornPiece<OwnSlot>[] =>
  pieces.filter((piece): piece is WornPiece<OwnSlot> => isOwnSlot(piece.slot))
export const jewelsOf = (pieces: readonly WornPiece[]): readonly WornPiece<JewelSlot>[] =>
  pieces.filter((piece): piece is WornPiece<JewelSlot> => isJewelSlot(piece.slot))

/** Only what is in the tree now: the jewel of a socket given back counts again if the socket does. */
export const inTheTree = (
  pieces: readonly WornPiece[],
  taken: readonly number[] | null
): readonly WornPiece[] =>
  pieces.filter(({ slot }) => {
    const socket = socketOf(slot)
    return socket === null || taken?.includes(socket) === true
  })

/** `base`: null where the game writes it inside the name, as in a magic item or one not identified. */
export type SeenPiece<Place extends OwnPlace = OwnSlot> = { readonly slot: Place } & Pick<
  CopiedHead,
  'name' | 'base' | 'kind' | 'rarity'
> & {
    /** As the game copied it, for its lines. */
    readonly text?: string
  }

/** What the person said the character they play wears, as the screens see it. */
export type OwnPieces = {
  readonly worn: readonly SeenPiece[]
  /** Places the person said to be empty, and nothing was put in since. */
  readonly bare?: readonly OwnSlot[]
  /** Weapons another one took the place of, the last first: they may be of the other set. */
  readonly displaced?: readonly SeenPiece[]
  /** Those of sockets the character does not have now are here too: who shows them leaves them out. */
  readonly jewels: readonly WornPiece<JewelSlot>[]
  /** There is an earlier choice to go back to. */
  readonly canUndo: boolean
  /** `anyone`: the app does not follow the game, or knows no character yet, so there is only one place
   *  to keep them. `unsure`: it does not know which one is being played, and shows and uses none. */
  readonly whose: 'character' | 'anyone' | 'unsure'
  /** The id of the character whose these are, as in `LiveState.characters`. */
  readonly character: string | null
  /** How many are kept, with those of every other character. */
  readonly everyone: number
  /** Kept without the app knowing for whom, as before it kept them apart. In use by nobody until the
   *  person says whose they are. */
  readonly unclaimed: { readonly id: string; readonly worn: readonly SeenPiece<OwnPlace>[] } | null
  /** Kept for one character after the game last spoke for it and before it showed another: they may be of
   *  that other one. By ids. */
  readonly strayed: {
    readonly from: string
    readonly to: string
    readonly worn: readonly SeenPiece<OwnPlace>[]
  } | null
  /** Only in the answer to an Undo: the names of what is not where it was before, for another piece is
   *  there by now. None when nothing was there. */
  readonly notBack?: readonly string[]
  /** What the AI did with a jewel, while nothing else changed after it. */
  readonly byAi?: { readonly id: string; readonly isUndone: boolean }
  /** What it asked for, waiting for the person's yes. `text`: null to take the jewel out. */
  readonly asked?: { readonly id: string; readonly slot: JewelSlot; readonly text: string | null }
}

export const NO_PIECES: OwnPieces = {
  worn: [],
  jewels: [],
  canUndo: false,
  whose: 'anyone',
  character: null,
  everyone: 0,
  unclaimed: null,
  strayed: null
}

/** Whose the pieces with nobody are: a character's id, or null for none of them. */
export type PiecesGiven = { readonly from: string; readonly to: string | null }

/** One piece, or with a null place all that strayed, from one character to another. */
export type PiecesMoved = {
  readonly from: string
  readonly to: string
  readonly slot: OwnPlace | null
}
