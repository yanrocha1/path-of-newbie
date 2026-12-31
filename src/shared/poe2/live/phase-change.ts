import type { Poe2Build, Poe2TreeSpec } from '../build/build-types'
import type { Poe2BuildPart } from '../build/build-parts'
import { gemsIn, treeIn, type BuildSelection } from '../build/build-view'
import { attributeOfPoint } from '../build/point-attributes'
import { phaseAtLevel, phasesOf, type BuildPhase } from '../build/phases'
import { givenByTrial } from './ascendancy-gems'
import { mostAt } from '../leveling/guide-points'
import { MAPS_FROM } from './level-points'
import { pointsOf } from './way-ahead'

/** What the next phase of a guide asks of who plays the one before it. */
export type PhaseChange = {
  readonly part: Poe2BuildPart
  /** The stage it begins with. */
  readonly stage: BuildPhase
  /** Points it does not have, to give back, and new ones. */
  readonly back: number
  readonly taken: number
  /** Points that stay, and that count only with one set of weapons from now on; and the other way. */
  readonly toWeapons: number
  readonly toEveryWeapon: number
  /** Points that stay and give another attribute. */
  readonly attributes: number
  /** By their names in English. */
  readonly gemsIn: readonly string[]
  readonly gemsOut: readonly string[]
  readonly piecesIn: readonly string[]
  readonly piecesOut: readonly string[]
}

const without = (all: Iterable<string>, other: ReadonlySet<string>): readonly string[] =>
  [...all].filter((one) => !other.has(one))

const gemNames = (build: Poe2Build, { skillSetId }: BuildSelection): ReadonlySet<string> =>
  new Set(gemsIn(build, skillSetId).flatMap(({ name, supports }) => [name, ...supports]))

const pieceNames = ({ sets }: Poe2Build, { itemSetId }: BuildSelection): ReadonlySet<string> =>
  new Set(
    Object.values(sets.items.find(({ id }) => id === itemSetId)?.slots ?? {}).map(
      ({ name, base }) => name || base
    )
  )

/** With which sets of weapons a point counts. */
function setOf(tree: Poe2TreeSpec, id: number): 'one' | 'other' | 'every' {
  const [first, second] = [tree.weaponSet1Nodes, tree.weaponSet2Nodes].map((all) =>
    all.includes(id)
  )
  return first === second ? 'every' : first ? 'one' : 'other'
}

/** In points of the levels, where one in each set of weapons is a single one: what it takes from the first
 *  to have the others too. */
function costPast(tree: Poe2TreeSpec, all: readonly number[], had: ReadonlySet<number>): number {
  const costOf = (ids: readonly number[]): number => {
    const sets = ids.map((id) => setOf(tree, id))
    const of = (wanted: string): number => sets.filter((set) => set === wanted).length
    return of('every') + Math.max(of('one'), of('other'))
  }
  return costOf(all) - costOf(all.filter((id) => had.has(id)))
}

const laterParts = ({ source }: Poe2Build): readonly Poe2BuildPart[] =>
  source.kind === 'planner' ? (source.parts ?? []).filter(({ used }) => used).slice(1) : []

/** The next phase of the guide after this level, and what changes with it. Null after the last one, or
 *  when nothing changes. */
export const nextPhaseChange = (
  build: Poe2Build,
  level: number,
  taken: readonly number[] | null = null
): PhaseChange | null =>
  changeWith(
    build,
    laterParts(build).find((one) => one.level > level),
    level,
    taken
  )

/** The same of the phase somebody of this level is in: null in the first one. */
export const begunPhaseChange = (
  build: Poe2Build,
  level: number,
  taken: readonly number[] | null = null
): PhaseChange | null =>
  changeWith(
    build,
    laterParts(build).findLast((one) => one.level <= level),
    level,
    taken
  )

/** With the points the person has, only what is still to do. */
function changeWith(
  build: Poe2Build,
  part: Poe2BuildPart | undefined,
  level: number,
  taken: readonly number[] | null
): PhaseChange | null {
  const phases = phasesOf(build)
  const [before, stage] = part
    ? [phaseAtLevel(phases, part.level - 1), phaseAtLevel(phases, part.level)]
    : []
  if (!part || !before || !stage || before === stage) {
    return null
  }
  const trees = [before, stage].map(({ selection }) => treeIn(build, selection.treeIndex))
  const [had, has] = trees.map((tree) => (tree ? pointsOf(tree) : new Set<number>())) as [
    ReadonlySet<number>,
    ReadonlySet<number>
  ]
  const [was, is] = trees
  const stays = was && is ? [...has].filter((id) => had.has(id)) : []
  const moved = stays.filter((id) => setOf(was!, id) !== setOf(is!, id))
  const toWeapons = moved.filter((id) => setOf(is!, id) !== 'every').length
  const [hadGems, hasGems] = [before, stage].map((one) => gemNames(build, one.selection)) as [
    ReadonlySet<string>,
    ReadonlySet<string>
  ]
  const [hadPieces, hasPieces] = [before, stage].map((one) => pieceNames(build, one.selection)) as [
    ReadonlySet<string>,
    ReadonlySet<string>
  ]
  const held = taken && new Set(taken)
  const back = was
    ? costPast(
        was,
        [...had].filter((id) => held?.has(id) ?? true),
        has
      )
    : 0
  const take = is ? costPast(is, [...has], new Set([...had, ...(held ?? [])])) : 0
  // The game never tells in which set a point is: with the new ones in, these are too.
  // Nobody has more than the levels and the campaign gave, whatever the guide marks.
  const when = Math.max(level, part.level)
  const stay = is
    ? costPast(is, [...has], new Set([...has].filter((id) => !(held ?? had).has(id))))
    : 0
  const kept = held ? stay : Math.min(stay, mostAt(part.level - 1))
  const fits = Math.max(0, mostAt(when) + Number(when >= MAPS_FROM) - kept)
  const isDone = back + take === 0 && [...has].some((id) => !had.has(id) && held?.has(id))
  const change = {
    part,
    stage,
    back,
    taken: Math.min(take, fits),
    toWeapons: isDone ? 0 : toWeapons,
    toEveryWeapon: isDone ? 0 : moved.length - toWeapons,
    attributes: stays.filter((id) => {
      const [before, now] = [was!, is!].map((one) => attributeOfPoint(one.attributeOverrides, id))
      return before && now && before !== now
    }).length,
    // What a later trial of the ascendancy gives is of no use yet.
    gemsIn: without(hasGems, hadGems).filter(
      (gem) => (givenByTrial(build, gem)?.level ?? 0) <= part.level
    ),
    gemsOut: without(hadGems, hasGems),
    piecesIn: without(hasPieces, hadPieces),
    piecesOut: without(hadPieces, hasPieces)
  }
  const { gemsIn: gems, gemsOut, piecesIn, piecesOut } = change
  const isSame =
    change.back + change.taken + change.toWeapons + change.toEveryWeapon + change.attributes ===
      0 && [gems, gemsOut, piecesIn, piecesOut].every(({ length }) => length === 0)
  return isSame ? null : change
}
