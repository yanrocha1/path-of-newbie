import type { Poe2Build } from '../build/build-types'
import { treeIn } from '../build/build-view'
import { phaseAtLevel, phasesOf } from '../build/phases'
import type { Poe2PlannerPlan } from '../build/planner-plan'
import { mostInStages, type StageOfPoints } from '../leveling/guide-points'
import type { Poe2CompactTree } from '../tree'
import { heldStage } from './points-ahead'
import { roomNow, type RoomNow, type SaidRooms } from './said-rooms'
import { changeTree, type TreeChange } from './set-change'
import { leavingIn, putInOrder, wayThrough, type PointStep, type Room } from './set-order'
import {
  asHeld,
  beginningOf,
  buildHasSets,
  canBeOfSet,
  countSets,
  freeAt,
  MOST_SLOTS,
  placedAs,
  placedIn,
  put,
  toGiveBack,
  standing,
  toPut,
  unitsOf,
  type Ground,
  type Placed,
  type PointIn,
  type SetCounts,
  type SetId
} from './weapon-sets'

/** A step of the way, and the stage of the build that asks for it. */
export type SetStep = PointStep & { readonly stage: number }

export type SetPath = {
  readonly ground: Ground
  /** The stage they are in, by its place in the build. */
  readonly stage: number
  /** Where each stage wants each point. */
  readonly wanted: readonly Placed[]
  readonly placed: Placed
  readonly counts: SetCounts
  /** All that can be put, stage after stage. What has to come out of another set first is not here, nor
   *  what no way leads to yet: `changeOf` has the first. */
  readonly steps: readonly SetStep[]
  /** What no way leads to yet, in the order it would follow: never offered. */
  readonly waiting: readonly PointIn[]
  /** Of the stage they are in, those a set has no place for before something of it is given back. */
  readonly shut: readonly PointIn[]
  /** What the person read in the game of each set, while it still makes sense. */
  readonly rooms: readonly [one: RoomNow | null, two: RoomNow | null]
}

type Who = {
  readonly level: number | null
  readonly taken: readonly number[]
  /** Taken back by the person, the last one first. */
  readonly dropped?: readonly number[]
  /** The stage they are in, when it is known by something else than the level. */
  readonly stage?: number
  readonly rooms?: SaidRooms
}

/** The trees of the build in the order they are played. */
const treesOf = (build: Poe2Build): readonly number[] => {
  const phases = phasesOf(build)
  return phases.length > 0
    ? phases.map(({ selection }) => selection.treeIndex)
    : [build.sets.activeTreeIndex]
}

/** The points in the order of the build's file, when it has one: one of a level not reached yet, or of
 *  one already gone, goes last. */
function sorterOf(
  plan: Poe2PlannerPlan | null,
  level: number | null
): ((all: readonly PointIn[]) => readonly PointIn[]) | null {
  if (!plan || level === null) {
    return null
  }
  const place = new Map<string, number>()
  plan.points.forEach(({ node, weaponSet, to }, at) => {
    const key = `${node}:${weaponSet}`
    if (to >= level && !place.has(key)) {
      place.set(key, at)
    }
  })
  const placeOf = ({ id, set }: PointIn): number =>
    place.get(`${id}:${set}`) ?? place.get(`${id}:0`) ?? Infinity
  return (all) => all.toSorted((a, b) => Math.sign(placeOf(a) - placeOf(b)) || 0)
}

const planOf = ({ source }: Poe2Build): Poe2PlannerPlan | null =>
  source.kind === 'planner' ? source.plan : null

/** The person's number for each set, moved along with the points since: each is supposed to be where
 *  these trees want it. */
function roomsNow(
  tree: Poe2CompactTree,
  said: SaidRooms | undefined,
  trees: readonly Placed[]
): SetPath['rooms'] {
  const setOf = (id: number): SetId | 'both' | undefined =>
    canBeOfSet(tree.nodes[String(id)]) ? placedAs(tree, [id], trees).get(id) : undefined
  return [roomNow(said?.[1], 1, setOf), roomNow(said?.[2], 2, setOf)]
}

/** What they already have in one set or in all cannot be put in another before it comes out. */
const isOpen = (placed: Placed, { id, set }: PointIn): boolean => {
  const held = placed.get(id)
  return held === undefined || (held !== 0 && set !== 0)
}

/** The way of a build that asks for points of one set of weapons, set by set. Null for any other, which
 *  has one way for everybody. */
export function setPath(build: Poe2Build, tree: Poe2CompactTree, who: Who): SetPath | null {
  if (!buildHasSets(build)) {
    return null
  }
  const wanted = treesOf(build).map((index): Placed => {
    const spec = treeIn(build, index)
    return spec ? placedIn(tree, spec) : new Map()
  })
  const stage = who.stage ?? stageOf(build, tree, who, wanted)
  const near = [...wanted.slice(stage), ...wanted.slice(0, stage).toReversed()]
  const placed = placedAs(tree, who.taken, near)
  const ground = { tree, starts: beginningOf(tree, ...wanted, placed) }
  const sort = sorterOf(planOf(build), who.level)
  const steps: SetStep[] = []
  const waiting: PointIn[] = []
  const shut: PointIn[] = []
  const counts = countSets(placed)
  const rooms = roomsNow(tree, who.rooms, near)
  let room: Room = [
    rooms[0]?.open ?? MOST_SLOTS - counts.one,
    rooms[1]?.open ?? MOST_SLOTS - counts.two
  ]
  let now = placed
  for (let at = stage; at < wanted.length; at += 1) {
    const missing = toPut(now, asHeld(ground, now, wanted[at]!)).filter((one) => isOpen(now, one))
    const all = putInOrder(ground, now, sort?.(missing) ?? missing, {
      isOrdered: sort !== null,
      first: who.dropped,
      room
    })
    const more = all.filter((step) => !step.isLoose)
    waiting.push(...all.filter((step) => step.isLoose).flatMap((step) => step.put))
    if (at === stage) {
      shut.push(...all.filter((step) => step.isShut).flatMap((step) => step.put))
    }
    const units = more.flatMap((step) => step.put)
    const usedOf = (set: SetId): number => units.filter((one) => one.set === set).length
    room = [room[0] - usedOf(1), room[1] - usedOf(2)]
    now = units.reduce(put, now)
    steps.push(...more.map((step) => ({ ...step, stage: at })))
  }
  return { ground, stage, wanted, placed, counts, steps, waiting, shut, rooms }
}

/** The one of their level, or a later one they already have whole. */
function stageOf(
  build: Poe2Build,
  tree: Poe2CompactTree,
  { level, taken }: Who,
  wanted: readonly Placed[]
): number {
  const phases = phasesOf(build)
  const ofLevel = level === null ? null : phaseAtLevel(phases, level)
  const whole = wanted.findLastIndex(
    (all) =>
      all.size > 0 && taken.length > 0 && toPut(placedAs(tree, taken, [all]), all).length === 0
  )
  const isSame = (one: number, other: number): boolean => {
    const [some, others] = [wanted[one]!, wanted[other]!]
    return some.size === others.size && [...some].every(([id, set]) => others.get(id) === set)
  }
  return Math.max(0, ofLevel ? phases.indexOf(ofLevel) : 0, heldStage(whole, level, phases, isSame))
}

/** What it takes to be as this stage wants: what to give back and what to put, now and later. */
export function changeOf(
  { ground, wanted, placed, counts }: SetPath,
  build: Poe2Build,
  {
    stage,
    level,
    dropped
  }: { readonly stage: number; readonly level: number | null; readonly dropped?: readonly number[] }
): TreeChange | null {
  const to = wanted[stage]
  if (!to || toGiveBack(placed, to).length === 0) {
    return null
  }
  const sort = sorterOf(planOf(build), level)
  return changeTree(ground, placed, to, freeAt(level, counts), {
    isOrdered: sort !== null,
    first: dropped,
    ...(sort && { sort })
  })
}

/** How much two trees differ, in points of the levels: one in each set is a single one. */
export function costBetween(
  { ground }: Pick<SetPath, 'ground'>,
  from: Placed,
  target: Placed
): { readonly back: number; readonly take: number; readonly stays: number } {
  const to = asHeld(ground, from, target)
  const kept: [PointIn['id'], SetId | 'both', SetId | 'both'][] = []
  for (const [id, held] of from) {
    const wanted = to.get(id)
    if (wanted === held || (held === 'both' && wanted === 0)) {
      kept.push([id, held, wanted])
    } else if (wanted === 'both' && held !== 0) {
      kept.push([id, held, held])
    } else if (held === 'both' && wanted !== undefined) {
      kept.push([id, wanted, wanted])
    }
  }
  const costOf = (all: Placed): number => countSets(all).points
  const stays = costOf(new Map(kept.map(([id, , wanted]) => [id, wanted])))
  return {
    back: costOf(from) - costOf(new Map(kept.map(([id, held]) => [id, held]))),
    take: costOf(to) - stays,
    stays
  }
}

/** How many points of the levels are missing until this stage is whole: never more than its levels
 *  give, whatever the guide marks. */
export function leftUntil(path: SetPath, stage: number, stages: readonly StageOfPoints[]): number {
  const { take, stays } = costBetween(path, path.placed, path.wanted[stage] ?? new Map())
  return Math.min(take, Math.max(0, mostInStages(withoutSets(stages))[stage]! - stays))
}

/** Counted in points of the levels, the sets add nothing to what a level gives. */
export const withoutSets = (stages: readonly StageOfPoints[]): readonly StageOfPoints[] =>
  stages.map(({ level, until }) => ({ level, until }))

/** What the file asks for by this level and they still lack, in points of the levels. */
export function dueNow(path: SetPath, plan: Poe2PlannerPlan, level: number): number {
  const due = new Map<number, SetId | 'both'>()
  for (const { node, weaponSet, from, to, ofAscendancy } of plan.points) {
    if (!ofAscendancy && from <= level && to >= level) {
      const before = due.get(node)
      due.set(node, before !== undefined && before !== weaponSet ? 'both' : weaponSet)
    }
  }
  const { take, stays } = costBetween(path, path.placed, due)
  return Math.min(take, Math.max(0, mostInStages([{ level, until: level }])[0]! - stays))
}

/** Where each stage of the build wants its points, the nearest to this level first. Empty for a build
 *  without points of one set of weapons. */
export function treesNear(
  build: Poe2Build,
  tree: Poe2CompactTree,
  level: number | null
): readonly Placed[] {
  if (!buildHasSets(build)) {
    return []
  }
  const phases = phasesOf(build)
  const now = level === null ? null : phaseAtLevel(phases, level)
  const at = now ? phases.indexOf(now) : 0
  const all = treesOf(build).flatMap((index) => {
    const spec = treeIn(build, index)
    return spec ? [placedIn(tree, spec)] : []
  })
  return [...all.slice(at), ...all.slice(0, at).toReversed()]
}

/** What these points cost, in points of the levels, wherever these trees want them. */
export const costOfIds = (
  tree: Poe2CompactTree,
  taken: Iterable<number>,
  trees: readonly Placed[]
): number => countSets(placedAs(tree, taken, trees)).points

/** What a click on a point takes: it, and the points that lead to it in a set that can hold them. */
export function takenWith(
  { ground, wanted, stage, steps }: SetPath,
  id: number,
  /** `named`: of `held`, those the game or the person named; the rest stand for a number typed. */
  {
    held,
    named,
    shown = []
  }: {
    readonly held: readonly number[]
    readonly named: readonly number[]
    /** The points of the stage they clicked on, which goes before any other. */
    readonly shown?: readonly number[]
  }
): readonly number[] {
  const trees = [...wanted.slice(stage), ...wanted.slice(0, stage).toReversed()]
  const isHeld = new Set(held)
  const isIt = (one: PointIn): boolean => one.id === id
  /** Whether all of these would hang from the beginning, in each set they are of. */
  const stand = (has: readonly number[], way: readonly number[]): boolean => {
    const loose = standing(
      ground.tree,
      placedAs(ground.tree, [...has, ...way], trees),
      ground.starts
    ).loose
    return !loose.some((one) => way.includes(one.id))
  }
  const find = (has: readonly number[], through: readonly PointIn[]): readonly number[] | null => {
    const placed = placedAs(ground.tree, has, trees)
    const short = wayThrough(ground, placed, through, isIt)?.map((one) => one.id)
    if (short && stand(has, short)) {
      return short
    }
    // One put in each set may be reached by a side of its own in each: all of them, less what is not needed.
    let way = [...new Set(through.map((one) => one.id))]
    if (!way.includes(id) || !stand(has, way)) {
      return null
    }
    for (const one of way.toReversed()) {
      const less = way.filter((other) => other !== one)
      way = one !== id && stand(has, less) ? less : way
    }
    return way
  }
  const at = steps.findIndex(({ put: some }) => some.some(isIt))
  const ways = [
    unitsOf(placedAs(ground.tree, shown, trees)),
    steps.slice(0, at + 1).flatMap((step) => step.put),
    ...trees.map((all) => unitsOf(all))
  ].map((all) => all.filter((one) => !isHeld.has(one.id)))
  const next = isHeld.has(id)
    ? [id]
    : (ways.reduce<readonly number[] | null>((way, all) => way ?? find(held, all), null) ?? [id])
  const isNamed = new Set(named)
  const supposed = held.filter((one) => !isNamed.has(one))
  return supposed.length > 0
    ? (find(named, unitsOf(placedAs(ground.tree, [...supposed, ...next], trees))) ?? next)
    : next
}

/** What goes with a point let go: it first, and what only it was holding in a set. */
export function letGoWith(
  { ground, wanted, stage }: SetPath,
  id: number,
  held: readonly number[]
): readonly number[] {
  const trees = [...wanted.slice(stage), ...wanted.slice(0, stage).toReversed()]
  const gone = leavingIn(ground, placedAs(ground.tree, held, trees), id)
  return [id, ...gone.filter((one) => one !== id)]
}
