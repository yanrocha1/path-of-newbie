import type { Poe2Build } from '../build'
import { baseInWords } from '../build/base-in-words'
import { fileSlot } from '../build/build-view'
import { officialBase, officialUnique } from '../build/game-names'
import { itemKind } from '../build/item-kinds'
import { kindInWords } from '../build/kind-in-words'
import type { BuildPhase } from '../build/phases'
import { ENGLISH_WORDS } from '../game-language'
import { ITEM_SLOTS, type ItemSlot } from '../highlight-targets'
import { LAST_LEVEL } from './act-levels'
import type { ActPiece, GameOfGuide } from './guide-acts'
import { lookForOf } from './look-for'

const FLASKS: readonly ItemSlot[] = ['lifeFlask', 'manaFlask']
const HANDS: readonly ItemSlot[] = ['weapon', 'offhand']

/** What a planner's author only described. Their words tell one from another, and which piece of the game
 *  they name; where they name none, the person reads them, and never the AI. */
function describedIn(
  { source }: Poe2Build,
  { level, until }: Worn,
  slot: ItemSlot,
  place: string,
  baseLevel: GameOfGuide['baseLevel']
): readonly Piece[] {
  const said =
    source.kind === 'planner'
      ? source.plan.notes.findLast(
          ({ kind, about, from, to }) =>
            kind === 'item' && about === place && from <= (until ?? LAST_LEVEL) && to >= level
        )
      : undefined
  if (!said) {
    return []
  }
  const base = baseInWords([said.text], place, ENGLISH_WORDS)
  const held = base === null && HANDS.includes(slot) ? kindInWords([said.text], place).kind : null
  const usable = (base === null ? null : baseLevel(base)) ?? 0
  const ofSpirit = spiritLines(said.text.split('\n'), held === 'sceptre' ? null : base)
  return [
    {
      slot,
      place,
      unique: null,
      base,
      ...(held && { held }),
      ...(base === null && !held && { said: said.text }),
      lookFor: lookForOf(said.text.split('\n')),
      level: Math.min(Math.max(level, said.from, usable), LAST_LEVEL),
      why: null,
      words: said.text,
      ...(ofSpirit.length > 0 && { ofSpirit })
    }
  ]
}

/** `words`: of the author, only to tell two pieces apart. `had`: the names its place had before it. */
export type Piece = ActPiece & {
  /** In the file: a second set of weapons has places of its own. */
  readonly place: string
  /** Its lines that speak of Spirit. */
  readonly ofSpirit?: readonly string[]
  readonly words?: string
  /** Another step already says it. */
  readonly isQuiet?: boolean
  readonly had?: readonly (string | null)[]
}
type Worn = Pick<BuildPhase, 'selection' | 'until'> & { readonly level: number }

export function piecesOf(
  build: Poe2Build,
  stage: Worn,
  baseLevel: GameOfGuide['baseLevel']
): readonly Piece[] {
  const { selection } = stage
  const slots = build.sets.items.find(({ id }) => id === selection.itemSetId)?.slots ?? {}
  const pieceIn = (slot: ItemSlot, weaponSet: 1 | 2): readonly Piece[] => {
    const place = fileSlot({ weaponSet }, slot)
    const item = slots[place]
    if (!item) {
      return describedIn(build, stage, slot, place, baseLevel)
    }
    // One the game does not have still fills its place, without the name somebody wrote.
    const unique = item.rarity === 'UNIQUE' ? officialUnique(item.name) : null
    const base = officialBase(item.base)
    const asked = Math.max(item.levelReq ?? 0, (base === null ? null : baseLevel(base)) ?? 0)
    const level = Math.min(Math.max(stage.level, asked), LAST_LEVEL)
    const lookFor = unique ? [] : lookForOf(item.lines)
    const ofSpirit = spiritLines(item.lines, item.base)
    return [
      {
        slot,
        place,
        unique,
        base,
        lookFor,
        level,
        why: null,
        ...(ofSpirit.length > 0 && { ofSpirit })
      }
    ]
  }
  const { weaponSet } = selection
  const other = weaponSet === 2 ? 1 : 2
  const all = ITEM_SLOTS.filter((slot) => !FLASKS.includes(slot)).flatMap((slot) => {
    const isHand = HANDS.includes(slot)
    const [now, also] = [pieceIn(slot, weaponSet), isHand ? pieceIn(slot, other) : []]
    return [...now, ...also]
  })
  // With only the first set there is nothing to tell apart.
  return all.some((one) => setOfHand(one) === 2)
    ? all.map((one) => ({ ...one, ...inSet(one) }))
    : all
}

/** Every sceptre of the game gives it by itself. */
const OF_SCEPTRE = '+100 to Spirit'
/** Those that change how much Spirit there is, or what skills keep of it. */
export const spiritLines = (lines: readonly string[], base: string | null): readonly string[] => [
  ...lines.filter((line) => /Spirit|Reserv/i.test(line)),
  ...(base !== null && itemKind(base) === 'sceptre' ? [OF_SCEPTRE] : [])
]

const setOfHand = ({ slot, place }: Piece): 1 | 2 | null =>
  HANDS.includes(slot) ? (place.endsWith('Swap') ? 2 : 1) : null
const inSet = (piece: Piece): Pick<ActPiece, 'weaponSet'> => {
  const weaponSet = setOfHand(piece)
  return weaponSet === null ? {} : { weaponSet }
}

const sameSlot = (slot: ItemSlot): string => slot.replace(/\d$/, '')
export const sameName = (a: Piece, b: Piece): boolean =>
  sameSlot(a.slot) === sameSlot(b.slot) &&
  a.unique === b.unique &&
  a.base === b.base &&
  a.words === b.words

/** Those that the ones before do not have, one for one: two of the same are two pieces. A weapon that
 *  goes to the other set is new there when what it takes the place of leaves the build, or goes to where
 *  this one was. */
export function newIn(now: readonly Piece[], worn: readonly Piece[]): readonly Piece[] {
  const left = [...worn]
  const isTaking = (piece: Piece): boolean => {
    const old = worn.find(({ place }) => place === piece.place)
    return old !== undefined && (!now.some((one) => sameName(one, old)) || isSwap(piece, now, worn))
  }
  const takes = (piece: Piece, isSure: boolean): boolean => {
    const at = left.findIndex(
      (one) =>
        sameName(one, piece) &&
        (one.place === piece.place ||
          (!isSure && (setOfHand(one) === setOfHand(piece) || !isTaking(piece))))
    )
    return at !== -1 && left.splice(at, 1).length > 0
  }
  return now.filter((piece) => !takes(piece, true)).filter((piece) => !takes(piece, false))
}

/** Two pieces, each now in the place of the other. */
function isSwap(piece: Piece, now: readonly Piece[], worn: readonly Piece[]): boolean {
  const old = worn.find(({ place }) => place === piece.place)
  const [set, other] = [setOfHand(piece), setOfHand(piece) === 1 ? 2 : 1]
  const isThere = (all: readonly Piece[], one: Piece): boolean =>
    all.some((each) => each.slot === piece.slot && setOfHand(each) === other && sameName(each, one))
  return (
    set !== null &&
    old !== undefined &&
    !sameName(old, piece) &&
    isThere(now, old) &&
    isThere(worn, piece)
  )
}

/** Two sets that change place are one step: the weapon that goes to the first one says it for all. */
export function asSwap(
  came: readonly Piece[],
  now: readonly Piece[],
  worn: readonly Piece[]
): readonly Piece[] {
  const swapped = came.filter((piece) => isSwap(piece, now, worn))
  const teller =
    swapped.find((one) => one.slot === 'weapon' && setOfHand(one) === 1) ??
    swapped.find((one) => setOfHand(one) === 1)
  const old = teller && worn.find(({ place }) => place === teller.place)
  return came.map((piece) =>
    piece === teller && old
      ? { ...piece, swaps: { unique: old.unique, base: old.base } }
      : swapped.includes(piece)
        ? { ...piece, isQuiet: true }
        : piece
  )
}

export const levelOf = ({ level }: Piece): number => level ?? 1
export const withoutWords = ({
  slot,
  unique,
  base,
  lookFor,
  level,
  why,
  leaves,
  swaps,
  weaponSet,
  until,
  held,
  said
}: Piece): ActPiece => ({
  slot,
  unique,
  base,
  lookFor,
  level,
  why,
  ...(leaves !== undefined && { leaves: swaps ? null : leaves }),
  ...(swaps && { swaps }),
  ...(weaponSet && { weaponSet }),
  ...(held && { held }),
  ...(said && { said }),
  ...(until !== undefined && { until })
})
const nameOf = ({ unique, base }: Piece): string | null => unique ?? base

/** By its place in the file, both sets of weapons: the one not in use stays with the person too. */
export const everyPlace = (
  build: Poe2Build,
  stage: Worn,
  baseLevel: GameOfGuide['baseLevel']
): ReadonlyMap<string, string | null> =>
  new Map(piecesOf(build, stage, baseLevel).map((piece) => [piece.place, nameOf(piece)] as const))

/** What the plan had in its place, unless the stage that brings it still has that one anywhere. */
export function leavesFor(piece: Piece, asked: readonly Piece[]): string | null {
  const inPlan = (name: string | null): boolean =>
    name === null ||
    asked.some((one) => sameSlot(one.slot) === sameSlot(piece.slot) && nameOf(one) === name)
  return piece.had?.findLast(inPlan) ?? null
}
