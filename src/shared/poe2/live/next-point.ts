import { nextPlannedPoint, plannedSteps, poolOf, type Poe2PlannerPlan } from '../build/planner-plan'
import { mostInStages } from '../leveling/guide-points'
import type { Poe2CompactTree, Poe2TreeNode } from '../tree'
import type { PointIn, SetId } from './weapon-sets'

const NAMED: readonly Poe2TreeNode['kind'][] = ['keystone', 'notable', 'jewel']

export type NextPoint = {
  readonly point: number
  /** What it leads to: a named point, or the one whose turn it is. */
  readonly to: number | null
  /** Only in a build with points of one set of weapons: in which to put it, and the one to put in the
   *  other set with the same point of the levels. */
  readonly set?: SetId
  readonly also?: PointIn
  /** Pays with a slot that already was: it takes no point. */
  readonly isPaid?: true
}

/** How the file of the game's planner goes on from this level. */
export type PlanAhead = {
  /** Points of the step of now the person still lacks: never more than their level gives. */
  readonly left: number
  /** The level in which the next ones come. */
  readonly nextLevel: number | null
}

/** The first step to the nearest named point, through what is missing. */
export function nearestNamed(
  tree: Poe2CompactTree,
  has: ReadonlySet<number>,
  missing: ReadonlySet<number>
): NextPoint | null {
  const nodeOf = (id: number): Poe2TreeNode | undefined => tree.nodes[String(id)]
  const reached = new Set(has)
  let edge = [...missing]
    .filter((id) => nodeOf(id)?.edges.some((other) => has.has(other)))
    .map((id) => ({ id, first: id }))
  const nearest = edge[0]
  edge.forEach(({ id }) => reached.add(id))
  while (edge.length > 0) {
    const named = edge.find(({ id }) => NAMED.includes(nodeOf(id)!.kind))
    if (named) {
      return { point: named.first, to: named.id }
    }
    const further: typeof edge = []
    for (const { id, first } of edge) {
      for (const other of nodeOf(id)!.edges) {
        if (missing.has(other) && !reached.has(other)) {
          reached.add(other)
          further.push({ id: other, first })
        }
      }
    }
    edge = further
  }
  return nearest ? { point: nearest.first, to: null } : null
}

/** The one rule of the next point, wherever the app shows it. A build that says the order is taken
 *  in it; any other, or one whose points are all out of reach, goes to the nearest named point the
 *  person lacks. The ascendancy's points are left out: they come from trials, not from levels. */
export function nextPoint(options: {
  readonly tree: Poe2CompactTree
  /** What the person has, with where the tree begins. */
  readonly has: ReadonlySet<number>
  /** What the stage on the screen has and the person does not. */
  readonly missing: ReadonlySet<number>
  readonly level: number | null
  /** The order, with only the points the build still has. */
  readonly plan: Poe2PlannerPlan | null
  /** What the person took back by hand, the last one first: the first of them within reach is next. */
  readonly first?: readonly number[]
}): { next: NextPoint | null; ahead: PlanAhead | null } {
  const { tree, has, level, plan } = options
  const isOfTree = (id: number): boolean => {
    const node = tree.nodes[String(id)]
    return node !== undefined && !node.ascendancy
  }
  const missing = new Set([...options.missing].filter(isOfTree))
  const isBeside = (id: number): boolean =>
    tree.nodes[String(id)]?.edges.some((other) => has.has(other)) === true
  const back = options.first?.find((id) => missing.has(id) && isBeside(id))
  const backNext = back === undefined ? null : { point: back, to: null }
  const planned = plan && level !== null ? nextPlannedPoint(plan, level, has) : null
  if (!plan || level === null || !planned) {
    return { next: backNext ?? nearestNamed(tree, has, missing), ahead: null }
  }
  const { now, next } = plannedSteps(plan, level)
  const ofNow = new Set(
    plan.points
      .filter(
        (point) =>
          poolOf(point) === 'tree' && now !== null && point.from <= now.level && point.to >= level
      )
      .map(({ node }) => node)
  )
  const due = [...ofNow].filter((id) => !has.has(id)).length
  // The file may mark the finished tree from the first level on: what does not fit yet comes later.
  const [most] = mostInStages([{ level, until: level }])
  const left = Math.min(due, Math.max(0, most! - (ofNow.size - due)))
  return {
    next: backNext ?? { point: planned.node, to: planned.node },
    ahead: { left, nextLevel: left < due ? level + 1 : (next?.level ?? null) }
  }
}
