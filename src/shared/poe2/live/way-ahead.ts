import {
  POE2_TREE_VERSIONS,
  type Poe2Build,
  type Poe2PlannerPlan,
  type Poe2TreeSpec
} from '../build'
import { treeIn } from '../build/build-view'
import { nextPlannedPoint, POOLS_OF_THE_TREE } from '../build/planner-plan'
import { phaseAtLevel, phasesOf, type BuildPhase } from '../build/phases'
import { classNameId, type ClassNameId } from '../class-names'
import type { Poe2CompactTree, Poe2TreeNode } from '../tree'
import { baseClassOf } from './game-class-names'
import { nextPoint, type NextPoint, type PlanAhead } from './next-point'
import type { EnteredAt } from './entered-at'
import type { SaidRooms } from './said-rooms'
import { dueNow, leftUntil, setPath, type SetPath } from './set-path'
import { toPut } from './weapon-sets'

/** The only tree the game's log speaks of. */
export const TREE_NOW = POE2_TREE_VERSIONS.at(-1) ?? null

const isStart = (node: Poe2TreeNode | undefined): boolean =>
  node?.kind === 'class-start' || node?.kind === 'ascendancy-start'

/** Every point a tree of the build marks, those of one set of weapons among them. */
export const pointsOf = (spec: Poe2TreeSpec): ReadonlySet<number> =>
  new Set([...spec.nodes, ...spec.weaponSet1Nodes, ...spec.weaponSet2Nodes])

/** The names the data has for the places where two classes begin. */
const START_NAMES: Partial<Record<ClassNameId, string>> = {
  shadow: 'SIX',
  monk: 'SIX',
  warrior: 'MARAUDER',
  ranger: 'RANGER',
  huntress: 'RANGER',
  duelist: 'DUELIST',
  mercenary: 'DUELIST',
  witch: 'WITCH',
  sorceress: 'WITCH',
  druid: 'TEMPLAR'
}

/** Whether both classes begin at the same point of the tree. */
export function beginTogether(one: ClassNameId, other: ClassNameId): boolean {
  const [a, b] = [baseClassOf(one), baseClassOf(other)]
  return a === b || (START_NAMES[a] !== undefined && START_NAMES[a] === START_NAMES[b])
}

export type PointsOwner = {
  readonly taken: readonly number[]
  readonly className: ClassNameId | null
  /** Taken back by the person, the last one first. */
  readonly dropped?: readonly number[]
  /** How many points the game still let them put in each set of weapons, as they read it there. */
  readonly rooms?: SaidRooms
  /** How many places each set has, when the game's log told all of them. */
  readonly setPlaces?: number
  readonly setsFull?: true
  readonly enteredAt?: EnteredAt
}

/** What the person has, with where it begins: nobody spends a point there, so the game never says
 *  it was taken. Points beside the beginning of another class do not make it theirs. */
export function pointsHeld(tree: Poe2CompactTree, { taken, className }: PointsOwner) {
  const begins = className && START_NAMES[baseClassOf(className)]
  const spent = new Set(taken.filter((id) => tree.nodes[String(id)]))
  const own = [...spent].map((id) => tree.nodes[String(id)])
  const ascendancy = own.find((node) => node?.ascendancy)?.ascendancy
  const starts = Object.values(tree.nodes)
    .filter((node) =>
      node.kind === 'class-start'
        ? begins
          ? node.name === begins
          : node.edges.some((id) => spent.has(id))
        : node.kind === 'ascendancy-start' && node.ascendancy === ascendancy
    )
    .map(({ id }) => id)
  return {
    spent,
    starts,
    has: new Set([...spent, ...starts]) as ReadonlySet<number>,
    inAscendancy: own.filter((node) => node?.ascendancy).length
  }
}

/** The order of a file of the game's planner, without what a swap accepted here took away. */
export function orderOf({ source, sets }: Poe2Build): Poe2PlannerPlan | null {
  if (source.kind !== 'planner') {
    return null
  }
  const kept = new Set(sets.trees.flatMap((spec) => [...pointsOf(spec)]))
  return { ...source.plan, points: source.plan.points.filter(({ node }) => kept.has(node)) }
}

/** How far in the order of the build the person is. */
type Ahead = {
  readonly level: number | null
  readonly plan: Poe2PlannerPlan | null
  /** The points of every stage of the build: a point of another one is still on its path. */
  readonly known?: ReadonlySet<number>
}

export type WayTo = {
  readonly missing: ReadonlySet<number>
  /** How many the person has and the build does not. */
  readonly outside: number
  readonly next: NextPoint | null
  /** Only of a build that says the order of its points. */
  readonly ahead: PlanAhead | null
  /** The build is of a class that begins in another place. */
  readonly isOtherClass: boolean
  /** Of a build with points of one set of weapons: how many points of the levels are missing. */
  readonly left?: number
}

/** The points of a stage and where its class begins: a file of the game's planner leaves that out, and
 *  without it a build of another class would look like a way for anybody. */
export function wantedIn(
  spec: Poe2TreeSpec,
  { character }: Poe2Build,
  tree: Poe2CompactTree
): ReadonlySet<number> {
  const all = pointsOf(spec)
  const ofBuild = classNameId(character.ascendancy) ?? classNameId(character.className)
  const begins = ofBuild && START_NAMES[baseClassOf(ofBuild)]
  const start = Object.values(tree.nodes).find(
    ({ kind, name }) => kind === 'class-start' && name === begins
  )
  return start ? new Set([...all, start.id]) : all
}

/** What separates the person from the points of one stage of the build. */
export function wayTo(
  tree: Poe2CompactTree,
  owner: PointsOwner,
  wanted: ReadonlySet<number>,
  { level, plan, known = wanted }: Ahead = { level: null, plan: null }
): WayTo {
  const { spent, starts, has } = pointsHeld(tree, owner)
  const nodeOf = (id: number): Poe2TreeNode | undefined => tree.nodes[String(id)]
  const classStarts = [...wanted].filter((id) => nodeOf(id)?.kind === 'class-start')
  const isOtherClass =
    classStarts.length > 0 &&
    starts.some((id) => nodeOf(id)?.kind === 'class-start') &&
    !classStarts.some((id) => has.has(id))
  const missing = new Set(
    (isOtherClass ? [] : [...wanted]).filter(
      (id) => nodeOf(id) && !isStart(nodeOf(id)) && !has.has(id)
    )
  )
  return {
    missing,
    outside: isOtherClass
      ? 0
      : [...spent].filter((id) => !known.has(id) && !isStart(nodeOf(id))).length,
    ...nextPoint({
      tree,
      has,
      missing,
      level,
      plan: isOtherClass ? null : plan,
      first: owner.dropped
    }),
    isOtherClass
  }
}

/** How many points are missing as the app counts them everywhere: the ascendancy's are won in its
 *  trials, and never mix with the ones the levels give. */
export function countMissing(
  tree: Poe2CompactTree,
  missing: Iterable<number>
): { readonly left: number; readonly inAscendancy: number } {
  const all = [...missing]
  const inAscendancy = all.filter((id) => tree.nodes[String(id)]?.ascendancy).length
  return { left: all.length - inAscendancy, inAscendancy }
}

/** The points still to take, in the order of the app's one rule: a build that says the order is taken
 *  in it, and any other begins with the point `goalOf` gives. */
export function inOrder<T extends { readonly id: number }>(
  points: readonly T[],
  build: Poe2Build,
  tree: Poe2CompactTree,
  who: PointsOwner & { readonly level: number | null }
): readonly T[] {
  const plan = orderOf(build)
  const byId = new Map(points.map((point) => [point.id, point]))
  const first: T[] = []
  const take = (id: number | undefined): boolean => {
    const point = id === undefined ? undefined : byId.get(id)
    if (point) {
      first.push(point)
      byId.delete(point.id)
    }
    return point !== undefined
  }
  const sets = setPath(build, tree, who)
  if (sets) {
    const inTurn = [...sets.steps.flatMap((step) => step.put), ...sets.waiting]
    inTurn.forEach(({ id }) => take(id))
    return [...first, ...byId.values()]
  }
  take(goalOf(build, tree, who)?.next?.point)
  if (plan && who.level !== null) {
    const has = new Set([...pointsHeld(tree, who).has, ...first.map(({ id }) => id)])
    const { level } = who
    // Those of a set of weapons have their place in the order too.
    const nextOf = (): number | undefined =>
      nextPlannedPoint(plan, level, has, POOLS_OF_THE_TREE)?.node
    let id = nextOf()
    while (id !== undefined && take(id)) {
      has.add(id)
      id = nextOf()
    }
  }
  return [...first, ...byId.values()]
}

/** The stage the person is walking to: the one of their level while it has a point to take, and then
 *  the next. `phase` is null when the file has one stage, or gives them no levels. */
export type Goal = WayTo & { readonly phase: BuildPhase | null }

export function goalOf(
  build: Poe2Build,
  tree: Poe2CompactTree,
  { level, ...owner }: PointsOwner & { readonly level: number | null }
): Goal | null {
  const phases = phasesOf(build)
  const first = level === null ? null : phaseAtLevel(phases, level)
  const ahead: readonly (BuildPhase | null)[] = first ? phases.slice(phases.indexOf(first)) : [null]
  const plan = orderOf(build)
  const { activeTreeIndex } = build.sets
  const trees = phases.length > 0 ? phases.map((one) => one.selection.treeIndex) : [activeTreeIndex]
  const known = new Set(
    trees.flatMap((index) => {
      const spec = treeIn(build, index)
      return spec ? [...pointsOf(spec)] : []
    })
  )
  const active = Math.max(0, trees.indexOf(activeTreeIndex))
  const sets = setPath(build, tree, { ...owner, level, ...(!first && { stage: active }) })
  let goal: Goal | null = null
  for (const phase of ahead) {
    const spec = treeIn(build, phase?.selection.treeIndex ?? activeTreeIndex)
    if (spec?.treeVersion === TREE_NOW && tree.version === TREE_NOW) {
      const every = wayTo(tree, owner, wantedIn(spec, build, tree), { level, plan, known })
      const at = phase ? phases.indexOf(phase) : active
      const way = {
        ...(sets && !every.isOtherClass ? bySets(every, sets, at, { level, plan, phases }) : every),
        phase
      }
      if (way.next || way.isOtherClass) {
        return way
      }
      // Only the ascendancy's are missing here, and they wait for its trials: the levels go on.
      goal = goal && goal.missing.size > 0 ? goal : way
    }
  }
  return goal
}

/** The same way with each point in its set: one point of the levels puts one in each. */
function bySets(
  way: WayTo,
  sets: SetPath,
  at: number,
  {
    level,
    plan,
    phases
  }: Pick<Ahead, 'level' | 'plan'> & { readonly phases: readonly BuildPhase[] }
): WayTo {
  const step = sets.steps.find((one) => one.stage === at)
  const [now, also] = step?.put ?? []
  const wanted = sets.wanted[at] ?? new Map()
  return {
    ...way,
    missing: new Set([...way.missing, ...toPut(sets.placed, wanted).map(({ id }) => id)]),
    next: now
      ? {
          point: now.id,
          to: null,
          set: now.set,
          ...(also && { also }),
          ...(step?.points === 0 && { isPaid: true as const })
        }
      : null,
    ahead:
      plan && level !== null && way.ahead
        ? { ...way.ahead, left: dueNow(sets, plan, level) }
        : way.ahead,
    left: leftUntil(
      sets,
      at,
      phases.length > 0
        ? phases.map((one) => ({ level: one.level, until: one.until ?? one.lastLevel }))
        : [{ level: null }]
    )
  }
}
