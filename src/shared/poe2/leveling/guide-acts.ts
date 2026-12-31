import type { ItemKind } from '../build/item-kinds'
import type { Poe2Build } from '../build'
import { ownSetOf, phasesOf, type BuildPhase } from '../build/phases'
import { treeIn } from '../build/build-view'
import { reachOfSource } from '../build/build-parts'
import { mainGemOf } from '../build/main-gem'
import type { ItemSlot } from '../highlight-targets'
import { askedAt, type AskedAt, type GemLevels } from '../live/level-news'
import { pointsHeld, pointsOf } from '../live/way-ahead'
import { hasSets } from '../live/weapon-sets'
import { withTrials } from '../live/ascendancy-gems'
import type { Poe2CompactTree } from '../tree'
import { classNameId } from '../class-names'
import { actOf, LAST_LEVEL, span } from './act-levels'
import { readyBefore } from './before-guide'
import { CAMPAIGN, REWARD_NODES } from './campaign-table'
import { guidePoints, type TreeStage } from './guide-points'
import {
  LEVELING_ACTS,
  type GemWarnings,
  type LevelingActId,
  type LevelingText
} from './leveling-types'
import {
  everyPlace,
  leavesFor,
  levelOf,
  newIn,
  piecesOf,
  sameName,
  withoutWords,
  type Piece
} from './guide-pieces'
import { gemWarnings } from './gem-warnings'
import { skillsByLevel, skillsIn } from './guide-skills'
import { withToward } from './points-toward'

export type ActGem = {
  readonly gem: string
  /** Null for one in use since before this act. */
  readonly level: number | null
  readonly instead: string | null
  readonly why: LevelingText | null
  /** Percent of damage the change gave in the engine; missing when nobody measured it. */
  readonly damage?: number
} & GemWarnings
export type ActSkill = ActGem & { readonly supports: readonly ActGem[] }
export type ActPiece = {
  readonly slot: ItemSlot
  readonly unique: string | null
  readonly base: string | null
  readonly lookFor: readonly LevelingText[]
  readonly level: number | null
  readonly why: LevelingText | null
  /** The name of what leaves the build from its very place; null when that is not sure, and missing in
   *  what no guide told. */
  readonly leaves?: string | null
  /** Of which set of weapons, in a build with both. */
  readonly weaponSet?: 1 | 2
  /** What is to be in the hand, where the guide says no more than that. */
  readonly held?: ItemKind
  /** The level the next one in its place comes at: from then on nobody asks for this one. */
  readonly until?: number
}
export type ActPoints = {
  readonly key: string
  readonly take: number
  readonly back: number
  readonly level: number | null
  readonly why: LevelingText | null
  /** The named points they lead to, the nearest first. */
  readonly toward?: readonly { readonly id: number; readonly name: string }[]
  /** When the tree changes for another: the points that go out, those that come in, and those that stay
   *  and only change the set of weapons they are of. */
  readonly turn?: {
    readonly gone: readonly number[]
    readonly came: readonly number[]
    readonly moved: readonly number[]
  }
  /** Points that stay and count with other weapons from now on: none of them is given up. */
  readonly moves?: number
  /** How many points of its tree there should be after it, to tell what the person already has. */
  readonly asks?: { readonly tree: TreeStage; readonly upTo: number }
}
/** What the build asks in an act. Null is what nobody said. */
export type BuildAct = {
  /** In use at the end of it, the main one first. */
  readonly skills: readonly ActSkill[] | null
  readonly pieces: readonly ActPiece[] | null
  readonly points: readonly ActPoints[] | null
  /** Before the guide begins: what of its first stage the game already lets one use. */
  readonly ready?: { readonly gems: readonly ActGem[]; readonly pieces: readonly ActPiece[] }
}
export type BuildActs = Readonly<Record<LevelingActId, BuildAct>>

export type GameOfGuide = {
  readonly gems: GemLevels
  readonly baseLevel: (base: string) => number | null
  /** One nobody spends a point of the levels on: a class's beginning or an ascendancy's. */
  readonly isFree: (point: number) => boolean
  /** The drawing of the build's tree; without it no point has a name. */
  readonly tree?: Poe2CompactTree | null
}

const NOTHING: BuildAct = { skills: null, pieces: null, points: null }
const ENDGAME_LEVEL = CAMPAIGN.acts.at(-1)?.from ?? 65

type Stage = BuildPhase & { readonly level: number }

/** The stages with a place in the levels: said by the file, by the act in the title, or by being the
 *  last one. Any other cannot be tied to an act. */
function stagesOf(build: Poe2Build): readonly Stage[] {
  const all = phasesOf(build)
  const timed = all.flatMap((phase): Stage[] =>
    phase.level === null ? [] : [{ ...phase, level: phase.level }]
  )
  const last = all.find((phase) => phase.final && phase.level === null)
  const highest = Math.max(ENDGAME_LEVEL, ...timed.map(({ level }) => level))
  return [
    ...timed.toSorted((a, b) => a.level - b.level),
    ...(last ? [{ ...last, level: Math.min(highest, LAST_LEVEL) }] : [])
  ]
}

/** A build whose stages have no levels is one stage: of the level its only file says, else its beginning
 *  or its end, by how far its points go. */
function onlyStage(build: Poe2Build): Stage {
  const { sets, source } = build
  const [part, ...others] = source.kind === 'planner' ? (source.parts ?? []) : []
  const isSaid = part !== undefined && others.length === 0 && part.by !== 'points'
  // Its points end long before the endgame: it is the first phase, and not the last.
  const isEarly = !isSaid && (reachOfSource(source)?.level ?? LAST_LEVEL) < ENDGAME_LEVEL
  const weaponSet = sets.items.find(({ id }) => id === sets.activeItemSetId)?.weaponSet
  return {
    key: String(sets.activeTreeIndex),
    level: isSaid ? part.level : isEarly ? 1 : ENDGAME_LEVEL,
    until: null,
    lastLevel: null,
    final: !isSaid && !isEarly,
    title: '',
    selection: {
      itemSetId: sets.activeItemSetId,
      weaponSet: weaponSet === 2 ? 2 : 1,
      skillSetId: sets.activeSkillSetId,
      treeIndex: sets.activeTreeIndex
    },
    configSetId: sets.activeConfigSetId
  }
}

/** Null when nothing says it: the plan then takes the build as the end of the way. */
export function guideBegins(build: Poe2Build): number | null {
  const [first = onlyStage(build)] = stagesOf(build)
  const isSaid = phasesOf(build).some(({ level }) => level === first.level) || !first.final
  return isSaid ? first.level : null
}

/** What the guide itself says, act by act: from its stages and the levels the game asks. Before its
 *  first stage it says nothing, and only what the game already lets one use is told. */
export function guideActs(build: Poe2Build, game: GameOfGuide): BuildActs {
  const told = stagesOf(build)
  const isOne = told.length === 0
  const stages = isOne ? [onlyStage(build)] : told
  const acts = Object.fromEntries(LEVELING_ACTS.map((act) => [act, { ...NOTHING }])) as Record<
    LevelingActId,
    { -readonly [Part in keyof BuildAct]: BuildAct[Part] }
  >
  const ends = reachOfSource(build.source)?.level ?? LAST_LEVEL

  const isPlanner = build.source.kind === 'planner'
  const having = (part: 'tree' | 'skill' | 'item'): readonly Stage[] =>
    stages.filter((stage) => isOne || isPlanner || ownSetOf(build, stage, part) !== null)
  // A set nobody filled says nothing.
  const wearing = (some: readonly Stage[]): readonly Stage[] =>
    some.filter((stage) => piecesOf(build, stage, game.baseLevel).length > 0)
  const [bySkill, byItem, byTree] = [having('skill'), wearing(having('item')), having('tree')]

  const [firstSkill] = bySkill
  const asking = (gems: GemLevels): ((level: number) => AskedAt) => {
    const known = new Map<number, AskedAt>()
    return (level) => {
      const found = known.get(level) ?? askedAt(build, level, gems, isOne ? [] : stages)
      known.set(level, found)
      return found
    }
  }
  const gems = withTrials(build, game.gems)
  const at = asking(gems)
  const { source } = build
  const begins = (source.kind === 'planner' ? (source.parts ?? []) : [])
    .filter(({ used }) => used)
    .map(({ level }) => level)
  const inUse = skillsByLevel({
    first: firstSkill?.level ?? LAST_LEVEL + 1,
    last: LAST_LEVEL,
    at,
    wholeAt: asking({ ...game.gems, usableFrom: () => 0 }),
    endOf: (level) =>
      begins.length < 2
        ? level
        : Math.min(LAST_LEVEL + 1, ...begins.filter((one) => one > level)) - 1,
    main: mainGemOf(build)
  })
  for (const act of LEVELING_ACTS) {
    const says = (some: readonly Stage[]): boolean =>
      some[0] !== undefined && some[0].level <= span(act).end && span(act).from <= ends
    acts[act].skills = firstSkill ? skillsIn(act, firstSkill.level, ends, inUse) : null
    acts[act].pieces = says(byItem) ? [] : null
    acts[act].points = says(byTree) ? [] : null
  }

  let worn: readonly Piece[] = []
  let asked: readonly Piece[] = []
  const had = new Map<string, readonly (string | null)[]>()
  for (const stage of byItem) {
    const now = piecesOf(build, stage, game.baseLevel)
    const places = everyPlace(build, stage, game.baseLevel)
    const stay = new Set(places.values())
    const came = newIn(now, worn).map((piece): Piece => {
      const before = had.get(piece.place) ?? []
      return { ...piece, had: before.map((name) => (stay.has(name) ? null : name)) }
    })
    // An empty place begins again: what it had left before.
    const kept = [...places].map(
      ([place, name]) => [place, [...(had.get(place) ?? []), name]] as const
    )
    had.clear()
    kept.forEach(([place, names]) => had.set(place, names))
    const nextOf = (old: Piece): Piece | undefined =>
      came.find((one) => one.place === old.place) ?? came.find((one) => sameName(one, old))
    // One that only goes to another place is still in use, unless the plan asks for it again there.
    const isStill = (old: Piece): boolean =>
      newIn([old], now).length === 0 &&
      (now.some((one) => one.place === old.place && sameName(one, old)) ||
        !came.some((one) => sameName(one, old)))
    // A weapon of two hands leaves nothing in the other one.
    const isFreed = ({ slot, place }: Piece): boolean =>
      slot === 'offhand' && !places.has(place) && places.has(place.replace('2', '1'))
    asked = [
      ...asked
        .map((old): Piece => {
          const until = isStill(old)
            ? null
            : (nextOf(old)?.level ?? (isFreed(old) ? stage.level : null))
          return until == null || old.until !== undefined ? old : { ...old, until }
        })
        // One nobody could wear before the next comes is never asked for.
        .filter((old) => old.until === undefined || levelOf(old) < old.until),
      ...came
    ]
    worn = now
  }
  for (const piece of asked) {
    const act = actOf(levelOf(piece))
    const told = withoutWords({ ...piece, leaves: leavesFor(piece, asked) })
    acts[act].pieces = [...(acts[act].pieces ?? []), told]
  }

  const spent = (ids: Iterable<number>): readonly number[] =>
    [...ids].filter((id) => !game.isFree(id) && !REWARD_NODES.has(id))
  const trees = byTree.map(({ key, level, selection }): TreeStage => {
    const tree = treeIn(build, selection.treeIndex)
    const ofSet = (ids: readonly number[] = []): ReadonlySet<number> => new Set(spent(ids))
    return {
      key,
      level,
      has: new Set(spent(tree ? pointsOf(tree) : [])),
      ...(hasSets(tree ?? null) && {
        ofOne: ofSet(tree?.weaponSet1Nodes),
        ofTwo: ofSet(tree?.weaponSet2Nodes)
      })
    }
  })
  const given = guidePoints(trees)
  const { tree } = game
  const { ascendancy, className } = build.character
  const ofClass = classNameId(ascendancy) ?? classNameId(className)
  const named = tree
    ? withToward(given, trees, tree, pointsHeld(tree, { taken: [], className: ofClass }).starts)
    : given
  for (const { act, points } of named) {
    acts[act].points = [...(acts[act].points ?? []), points]
  }

  const [first] = stages
  const ready = readyBefore(
    { gems },
    {
      skills: at(first!.level).skills,
      pieces: byItem[0] ? piecesOf(build, { ...byItem[0], level: 1 }, game.baseLevel) : [],
      act: actOf(first!.level)
    }
  )
  for (const [act, early] of ready) {
    acts[act].ready = early
  }
  const warned = gemWarnings({ build, gems, asked, ready, inUse })
  for (const act of LEVELING_ACTS) {
    acts[act].skills = acts[act].skills?.map(warned.skill) ?? null
    const early = acts[act].ready
    acts[act].ready = early && { ...early, gems: early.gems.map((gem) => warned.gem(gem)) }
  }
  return acts
}
