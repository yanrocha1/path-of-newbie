import type { Poe2Build } from '../build'
import { fileSlot } from '../build/build-view'
import { officialBase, officialUnique } from '../build/game-names'
import type { BuildPhase } from '../build/phases'
import { ITEM_SLOTS, type ItemSlot } from '../highlight-targets'
import { LAST_LEVEL } from './act-levels'
import type { ActPiece, GameOfGuide } from './guide-acts'
import { lookForOf } from './look-for'

const FLASKS: readonly ItemSlot[] = ['lifeFlask', 'manaFlask']

/** What a planner's author only described: its own words tell one from another and go no further. */
function describedIn(
  { source }: Poe2Build,
  { selection, level, until }: Worn,
  slot: ItemSlot
): readonly Piece[] {
  const place = fileSlot(selection, slot)
  const said =
    source.kind === 'planner'
      ? source.plan.notes.findLast(
          ({ kind, about, from, to }) =>
            kind === 'item' && about === place && from <= (until ?? LAST_LEVEL) && to >= level
        )
      : undefined
  return said
    ? [
        {
          slot,
          unique: null,
          base: null,
          lookFor: lookForOf(said.text.split('\n')),
          level: Math.min(Math.max(level, said.from), LAST_LEVEL),
          why: null,
          words: said.text
        }
      ]
    : []
}

/** `words`: of the author, only to tell two pieces apart. `had`: the names its place had before it. */
export type Piece = ActPiece & {
  readonly words?: string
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
  return ITEM_SLOTS.filter((slot) => !FLASKS.includes(slot)).flatMap((slot): Piece[] => {
    const item = slots[fileSlot(selection, slot)]
    if (!item) {
      return [...describedIn(build, stage, slot)]
    }
    // One the game does not have still fills its place, without the name somebody wrote.
    const unique = item.rarity === 'UNIQUE' ? officialUnique(item.name) : null
    const base = officialBase(item.base)
    const asked = Math.max(item.levelReq ?? 0, (base === null ? null : baseLevel(base)) ?? 0)
    const level = Math.min(Math.max(stage.level, asked), LAST_LEVEL)
    const lookFor = unique ? [] : lookForOf(item.lines)
    return [{ slot, unique, base, lookFor, level, why: null }]
  })
}

const sameSlot = (slot: ItemSlot): string => slot.replace(/\d$/, '')
export const sameName = (a: Piece, b: Piece): boolean =>
  sameSlot(a.slot) === sameSlot(b.slot) &&
  a.unique === b.unique &&
  a.base === b.base &&
  a.words === b.words

export const levelOf = ({ level }: Piece): number => level ?? 1
export const withoutWords = ({
  slot,
  unique,
  base,
  lookFor,
  level,
  why,
  leaves
}: Piece): ActPiece => ({
  slot,
  unique,
  base,
  lookFor,
  level,
  why,
  ...(leaves !== undefined && { leaves })
})
const nameOf = ({ unique, base }: Piece): string | null => unique ?? base

/** By its place in the file, both sets of weapons: the one not in use stays with the person too. */
export const everyPlace = (
  build: Poe2Build,
  stage: Worn,
  baseLevel: GameOfGuide['baseLevel']
): ReadonlyMap<string, string | null> =>
  new Map(
    ([1, 2] as const).flatMap((weaponSet) => {
      const selection = { ...stage.selection, weaponSet }
      return piecesOf(build, { ...stage, selection }, baseLevel).map(
        (piece) => [fileSlot(selection, piece.slot), nameOf(piece)] as const
      )
    })
  )

/** What the plan had in its place, unless the stage that brings it still has that one anywhere. */
export function leavesFor(piece: Piece, asked: readonly Piece[]): string | null {
  const inPlan = (name: string | null): boolean =>
    name === null ||
    asked.some((one) => sameSlot(one.slot) === sameSlot(piece.slot) && nameOf(one) === name)
  return piece.had?.findLast(inPlan) ?? null
}
