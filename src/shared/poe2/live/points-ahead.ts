import type { Poe2CompactTree, Poe2TreeNode } from '../tree'

/** One stage of the build, in the order they are played. */
export type PathStage = {
  /** From which level on it is worn; null when the build does not say. */
  readonly level: number | null
  readonly points: readonly number[]
  /** Its last level, where the build says it, and how many of its points are of each set of weapons. */
  readonly until?: number | null
  readonly ofSets?: readonly [number, number]
}

export type PointAhead = {
  readonly id: number
  /** The place, in the list of stages, of the one that asks for it. */
  readonly stage: number
}

export type PointsAhead = {
  /** The stage the character is in, and the one of the next point: often the same. */
  readonly stage: number
  readonly nextStage: number
  /** What the person has, or what somebody of this level following the build would have. */
  readonly taken: readonly number[]
  readonly estimated: boolean
  /** Every point still missing, in the order to take them. */
  readonly next: readonly PointAhead[]
  /** The ascendancy's are won in its trials and not by level, so they never mix with the others. */
  readonly ascendancy: readonly PointAhead[]
  /** Taken, and in no stage of the build. */
  readonly offPath: readonly number[]
  /** Taken for an earlier stage and dropped by the next one: to be given back. */
  readonly giveBack: readonly number[]
}

export type Graph = {
  readonly node: (id: number) => Poe2TreeNode | undefined
  readonly near: (id: number) => readonly number[]
}

/** The data may write a line at only one of its ends. */
function graphOf(tree: Poe2CompactTree): Graph {
  const near = new Map<number, Set<number>>()
  const join = (from: number, to: number): void => {
    const known = near.get(from)
    if (known) {
      known.add(to)
    } else {
      near.set(from, new Set([to]))
    }
  }
  for (const { id, edges } of Object.values(tree.nodes)) {
    for (const other of edges) {
      join(id, other)
      join(other, id)
    }
  }
  return {
    node: (id) => tree.nodes[String(id)],
    near: (id) => [...(near.get(id) ?? [])]
  }
}

const graphs = new WeakMap<Poe2CompactTree, Graph>()

export function graphIn(tree: Poe2CompactTree): Graph {
  const known = graphs.get(tree) ?? graphOf(tree)
  graphs.set(tree, known)
  return known
}

const isStart = (node: Poe2TreeNode): boolean =>
  node.kind === 'class-start' || node.kind === 'ascendancy-start'
const isGoal = (node: Poe2TreeNode | undefined): boolean =>
  node?.kind === 'notable' || node?.kind === 'keystone' || node?.kind === 'jewel'

/** Everything reached from `from` without leaving `inside`. */
export function reached(
  graph: Graph,
  from: Iterable<number>,
  inside: ReadonlySet<number>
): Set<number> {
  const found = new Set(from)
  for (const id of found) {
    for (const other of graph.near(id)) {
      if (inside.has(other)) {
        found.add(other)
      }
    }
  }
  return found
}

/** The shortest way from what is held to the nearest wanted point, without the start of it. */
export function wayTo(
  graph: Graph,
  held: ReadonlySet<number>,
  through: ReadonlySet<number>,
  wanted: (id: number) => boolean
): readonly number[] | null {
  const cameFrom = new Map<number, number | null>([...held].map((id) => [id, null]))
  for (const [id] of cameFrom) {
    if (!held.has(id) && wanted(id)) {
      const way: number[] = []
      for (
        let at: number | null = id;
        at !== null && !held.has(at);
        at = cameFrom.get(at) ?? null
      ) {
        way.unshift(at)
      }
      return way
    }
    for (const other of graph.near(id)) {
      if (through.has(other) && !cameFrom.has(other)) {
        cameFrom.set(other, id)
      }
    }
  }
  return null
}

/** The missing points of one stage. First what joins again a piece left loose by a point given back,
 *  then the nearest big point each time, then the small ones around. */
function orderOf(
  graph: Graph,
  starts: ReadonlySet<number>,
  taken: ReadonlySet<number>,
  points: readonly number[]
): readonly number[] {
  const missing = new Set(points.filter((id) => !taken.has(id)))
  const order: number[] = []
  let held = reached(graph, starts, taken)
  const through = new Set([...points, ...taken])
  const loose = new Set([...taken].filter((id) => !held.has(id)))
  const walk = (way: readonly number[]): void => {
    for (const id of way) {
      loose.delete(id)
      if (missing.delete(id)) {
        order.push(id)
      }
    }
    held = reached(graph, [...held, ...way], new Set([...taken, ...order]))
    for (const id of loose) {
      if (held.has(id)) {
        loose.delete(id)
      }
    }
  }
  while (missing.size > 0) {
    const way =
      (loose.size > 0 ? wayTo(graph, held, through, (id) => loose.has(id)) : null) ??
      wayTo(graph, held, through, (id) => missing.has(id) && isGoal(graph.node(id))) ??
      wayTo(graph, held, through, (id) => missing.has(id))
    if (way) {
      walk(way)
    } else if (loose.size > 0) {
      // No way back to them in this build: go on from where they are.
      held = new Set([...held, ...loose])
      loose.clear()
    } else {
      // Not joined to anything in the data; better listed last than forgotten.
      return [...order, ...missing]
    }
  }
  return order
}

type Side = 'tree' | 'ascendancy'

/** Where the way begins: the class's own start is the one with most of the points around it, since a
 *  long way may pass by another class's. */
export function startsOf(graph: Graph, points: readonly number[], side: Side): ReadonlySet<number> {
  const kind = side === 'tree' ? 'class-start' : 'ascendancy-start'
  const own = new Set(points.map((id) => graph.node(id)?.ascendancy))
  const around = new Map<number, number>()
  for (const id of new Set(points)) {
    for (const start of graph.near(id)) {
      const node = graph.node(start)
      if (node?.kind === kind && own.has(node.ascendancy)) {
        around.set(start, (around.get(start) ?? 0) + 1)
      }
    }
  }
  const [first] = [...around].toSorted(([, a], [, b]) => b - a)
  return new Set(first ? [first[0]] : [])
}

/** What is missing on one side of the tree, stage after stage. */
function ahead(
  graph: Graph,
  stages: readonly (readonly number[])[],
  from: number,
  taken: readonly number[],
  side: Side
): readonly PointAhead[] {
  const onSide = (id: number): boolean =>
    (graph.node(id)?.ascendancy !== undefined) === (side === 'ascendancy')
  const all = stages.map((points) => points.filter(onSide))
  const has = new Set(taken.filter(onSide))
  const starts = startsOf(graph, [...all.flat(), ...has], side)
  const found: PointAhead[] = []
  for (let stage = from; stage < all.length; stage += 1) {
    for (const id of orderOf(graph, starts, has, all[stage] ?? [])) {
      has.add(id)
      found.push({ id, stage })
    }
  }
  return found
}

/** The last stage this level reaches; the first one below them all. */
function stageAt(stages: readonly PathStage[], level: number | null): number {
  const reachedLast =
    level === null
      ? -1
      : stages.findLastIndex((stage) => stage.level !== null && stage.level <= level)
  return Math.max(0, reachedLast)
}

/** `whole`: the last stage already held. Points say nothing between stages with the same tree, which
 *  change only gems and pieces: there the first one stands, and the level says the rest. */
export function heldStage(
  whole: number,
  level: number | null,
  stages: readonly { readonly level: number | null }[],
  isSame: (one: number, other: number) => boolean
): number {
  let at = whole
  while (level !== null && at > 0 && stages[at]?.level != null && isSame(at, at - 1)) {
    at -= 1
  }
  return at
}

/** What a character of this level would have by following the build: only for while nobody says. */
function estimate(
  graph: Graph,
  stages: readonly PathStage[],
  level: number | null
): readonly number[] {
  const stage = stageAt(stages, level)
  const from = stages[stage]
  if (level === null || !from) {
    return []
  }
  const isReached = from.level !== null && from.level <= level
  const has = isReached ? from.points : []
  // One point for each level; the campaign's own are not counted, for nobody knows which were done.
  const more = level - (isReached ? (from.level ?? 0) : 1)
  const lists = stages.map(({ points }) => points)
  return [
    ...has,
    ...ahead(graph, lists, stage, has, 'tree')
      .slice(0, more)
      .map(({ id }) => id)
  ]
}

/** The points to take from here on: the build's, stage after stage, less those already taken. */
export function pointsAhead(ask: {
  readonly tree: Poe2CompactTree
  readonly stages: readonly PathStage[]
  readonly level: number | null
  readonly taken: readonly number[] | null
  /** The stage on the screen, for while nobody says which one the character is in. */
  readonly stage?: number
}): PointsAhead {
  const graph = graphIn(ask.tree)
  // Starts cost nothing, and a number the tree does not know cannot be shown.
  const real = (points: readonly number[]): number[] =>
    [...new Set(points)].filter((id) => {
      const node = graph.node(id)
      return node !== undefined && !isStart(node) && node.kind !== 'mastery'
    })
  const stages = ask.stages.map(({ level, points }) => ({ level, points: real(points) }))
  const looked = ask.stage === undefined ? undefined : stages[ask.stage]
  const taken = ask.taken ? real(ask.taken) : (looked?.points ?? estimate(graph, stages, ask.level))
  const has = new Set(taken)
  // An estimate says nothing of a stage that has a level of its own. The ascendancy's points are won
  // apart, and nobody marks them: they hold no stage back.
  const passives = stages.map(({ points }) =>
    points.filter((id) => graph.node(id)?.ascendancy === undefined)
  )
  const whole = stages.findLastIndex(({ level }, at) => {
    const points = passives[at]!
    return (
      (ask.taken !== null || level === null) &&
      points.length > 0 &&
      points.every((id) => has.has(id))
    )
  })
  const isSame = (one: number, other: number): boolean => {
    const [some, others] = [passives[one]!, new Set(passives[other]!)]
    return some.length === others.size && some.every((id) => others.has(id))
  }
  const held = heldStage(whole, ask.level, stages, isSame)
  const stage = looked ? stages.indexOf(looked) : Math.max(stageAt(stages, ask.level), held)
  const lists = stages.map(({ points }) => points)
  const next = ahead(graph, lists, stage, taken, 'tree')
  const nextStage = next[0]?.stage ?? stage
  const wanted = new Set(lists.slice(nextStage).flat())
  const known = new Set(lists.flat())
  return {
    stage,
    nextStage,
    taken,
    estimated: ask.taken === null,
    next,
    ascendancy: ahead(graph, lists, stage, taken, 'ascendancy'),
    offPath: taken.filter((id) => !known.has(id)),
    giveBack: taken.filter((id) => known.has(id) && !wanted.has(id))
  }
}
