import type { Poe2Build } from '../build/build-types'
import { treeIn } from '../build/build-view'
import { phaseAtLevel, phasesOf } from '../build/phases'
import type { Poe2PlannerPlan } from '../build/planner-plan'
import { mostInStages, type StageOfPoints } from '../leveling/guide-points'
import type { Poe2CompactTree } from '../tree'
import { stagesFor, type EnteredAt } from './entered-at'
import { mostEverAt } from './level-points'
import { heldStage } from './points-ahead'
import { roomNow, type RoomNow, type SaidRooms } from './said-rooms'
import { changeTree, type TreeChange } from './set-change'
import { costWith, putInOrder, type PointStep, type Room } from './set-order'
import {
  asHeld,
  beginningOf,
  buildHasSets,
  canBeOfSet,
  countSets,
  freeAt,
  MOST_SLOTS,
  mostSlotsOf,
  placedAs,
  placedIn,
  put,
  toGiveBack,
  toPut,
  type Ground,
  type Placed,
  type PointIn,
  type SetCounts,
  type SetId,
  type TreesFor
} from './weapon-sets'

/** A step of the way, and the stage of the build that asks for it. */
export type SetStep = PointStep & { readonly stage: number }

export type SetPath = {
  readonly ground: Ground
  /** The stage they are in, by its place in the build. */
  readonly stage: number
  /** Where each stage wants each point. */
  readonly wanted: readonly Placed[]
  /** Which stages say the set of each point, the nearest to when it went in first. */
  readonly near: TreesFor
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
  /** How many places each set has, as the game's log told it. Null while that is only supposed. */
  readonly places: number | null
  /** No number of the person's can be above this. */
  readonly mostOpen: number
  /** By the log both sets are full, whatever the app supposes of each point. */
  readonly isFull: boolean
  /** They have more than a set or the level can hold: where each point is nobody knows, until the person
   *  tells the number of both sets. */
  readonly isLost: boolean
  /** How many more points each set takes. */
  readonly room: Room
  /** How many more points set 1 has, next to set 2, than supposed: by the two numbers of the person. */
  readonly lead: number
}

type Who = {
  readonly level: number | null
  readonly taken: readonly number[]
  /** False when the level is only that of the build's file. */
  readonly isLevelTold?: boolean
  /** Taken back by the person, the last one first. */
  readonly dropped?: readonly number[]
  /** The stage they are in, when it is known by something else than the level. */
  readonly stage?: number
  readonly rooms?: SaidRooms
  readonly setPlaces?: number
  readonly setsFull?: true
  readonly enteredAt?: EnteredAt
}

/** The trees of the build in the order they are played. */
const treesOf = (build: Poe2Build): readonly number[] => {
  const phases = phasesOf(build)
  return phases.length > 0
    ? phases.map(({ selection }) => selection.treeIndex)
    : [build.sets.activeTreeIndex]
}

const wantedBy = (build: Poe2Build, tree: Poe2CompactTree): readonly Placed[] =>
  treesOf(build).map((index) => {
    const spec = treeIn(build, index)
    return spec ? placedIn(tree, spec) : new Map()
  })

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
  rooms: SaidRooms | undefined,
  mostOpen: number,
  trees: TreesFor
): SetPath['rooms'] {
  const setOf = (id: number): SetId | 'both' | undefined =>
    canBeOfSet(tree.nodes[String(id)]) ? placedAs(tree, [id], trees).get(id) : undefined
  const roomOf = (set: 1 | 2): RoomNow | null => {
    const now = roomNow(rooms?.[set], set, setOf)
    return now && now.open <= mostOpen ? now : null
  }
  return [roomOf(1), roomOf(2)]
}

const nearIn =
  (wanted: readonly Placed[], stages: ReturnType<typeof stagesFor>): TreesFor =>
  (id) =>
    stages(id).flatMap((at) => wanted[at] ?? [])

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
  const wanted = wantedBy(build, tree)
  const stage = who.stage ?? stageOf(build, tree, who, wanted)
  const near = nearIn(wanted, stagesFor(phasesOf(build), stage, who.enteredAt))
  const placed = placedAs(tree, who.taken, near)
  const ground = { tree, starts: beginningOf(tree, ...wanted, placed) }
  const sort = sorterOf(planOf(build), who.level)
  const steps: SetStep[] = []
  const waiting: PointIn[] = []
  const shut: PointIn[] = []
  const counts = countSets(placed)
  // With more points in a set than were read, some place was not read.
  const read = who.setPlaces ?? null
  const places = read !== null && Math.max(counts.one, counts.two) > read ? null : read
  const mostOpen = places ?? mostSlotsOf(who.level, counts)
  const rooms = roomsNow(tree, who.rooms, mostOpen, near)
  const isFull = who.setsFull === true && places !== null
  const isTooMany =
    Math.max(counts.one, counts.two) > MOST_SLOTS ||
    (who.level !== null && who.isLevelTold !== false && counts.points > mostEverAt(who.level))
  const isLost = isTooMany && rooms.includes(null)
  const roomOf = (set: 0 | 1, held: number): number =>
    isLost ? 0 : (rooms[set]?.open ?? (isFull ? 0 : Math.max(0, (places ?? MOST_SLOTS) - held)))
  const begin: Room = [roomOf(0, counts.one), roomOf(1, counts.two)]
  const [one, two] = rooms
  const lead = one && two ? two.open - one.open - (counts.one - counts.two) : 0
  let room = begin
  let now = placed
  for (let at = stage; at < wanted.length; at += 1) {
    const missing = toPut(now, asHeld(ground, now, wanted[at]!)).filter((one) => isOpen(now, one))
    const all = putInOrder(ground, now, sort?.(missing) ?? missing, {
      isOrdered: sort !== null,
      first: who.dropped,
      room,
      lead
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
  return {
    ground,
    stage,
    wanted,
    near,
    placed,
    counts,
    steps,
    waiting,
    shut,
    rooms,
    places,
    mostOpen,
    isFull,
    isLost,
    room: begin,
    lead
  }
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
  { ground, wanted, placed, counts, room, lead }: SetPath,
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
  return changeTree(
    ground,
    placed,
    to,
    freeAt(level, { ...counts, points: costWith(placed, lead) }),
    {
      isOrdered: sort !== null,
      first: dropped,
      room,
      lead,
      ...(sort && { sort })
    }
  )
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

/** For each point, where the stages of the build want it, the nearest to when it went in or to this level
 *  first. Null for a build without points of one set of weapons. */
export function treesNear(
  build: Poe2Build,
  tree: Poe2CompactTree,
  level: number | null,
  enteredAt?: EnteredAt
): TreesFor | null {
  if (!buildHasSets(build)) {
    return null
  }
  const phases = phasesOf(build)
  const now = level === null ? null : phaseAtLevel(phases, level)
  return nearIn(wantedBy(build, tree), stagesFor(phases, now ? phases.indexOf(now) : 0, enteredAt))
}

/** What these points cost, in points of the levels, wherever these trees want them. */
export const costOfIds = (
  tree: Poe2CompactTree,
  taken: Iterable<number>,
  trees: Parameters<typeof placedAs>[2]
): number => countSets(placedAs(tree, taken, trees)).points
