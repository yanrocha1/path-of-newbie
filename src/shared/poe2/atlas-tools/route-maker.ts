import { connectedPoints, pointsUsed } from '../atlas/atlas-paths'
import { reachWithLate, type AtlasReach } from '../atlas/atlas-reach'
import type { AtlasGraph, AtlasStep, AtlasText } from '../atlas/atlas-types'

export type WantedPoint = {
  readonly point: number
  readonly option?: string
  readonly reason?: AtlasText
}

export type RouteAsked = {
  /** The most important first. */
  readonly wanted: readonly WantedPoint[]
  /** After those, in this very order. */
  readonly inOrder?: readonly WantedPoint[]
  /** Then every other point, the nearest first; `worth` says which of two as near goes first. */
  readonly rest?: (id: number) => number
  /** The option of a point still out for which nobody said one. */
  readonly pick?: (id: number) => Pick<WantedPoint, 'option' | 'reason'> | undefined
  /** No way to another point goes through these while there is any other. */
  readonly late?: ReadonlySet<number>
  readonly placed: readonly number[]
  readonly options: Readonly<Record<string, string>>
  /** How many points the person still has to spend, when they said it. */
  readonly limit?: number
}

export type RouteMade = {
  /** What was asked for by importance, with the points between them. */
  readonly first: readonly AtlasStep[]
  readonly after: readonly AtlasStep[]
  readonly cost: number
  readonly leftOut: readonly {
    readonly point: number
    readonly why: 'no-room' | 'no-path'
    /** The points it asked for when it did not fit. */
    readonly cost: number
  }[]
}

/** The tree with only these points, for paths that go through nothing else. */
const within = (tree: AtlasGraph, ids: ReadonlySet<number>): AtlasGraph => ({
  ...tree,
  nodes: Object.fromEntries(
    Object.entries(tree.nodes).filter(([, { id }]) => ids.has(id) || tree.starts.includes(id))
  )
})

/**
 * Links the points by the cheapest way, from what the person has. Importance decides what fits; the
 * order of placing also looks at the price, so the first points already count: one less important
 * goes ahead only when it costs less than half.
 */
export function makeRoute(tree: AtlasGraph, asked: RouteAsked): RouteMade {
  const placed = connectedPoints(tree, asked.placed)
  const has = new Set([...tree.starts, ...placed])
  // One no path ties to a start any more is still paid for.
  const paid = new Set(asked.placed)
  const priceOf = (way: readonly number[]): number =>
    pointsUsed(
      tree,
      way.filter((id) => !paid.has(id))
    )
  const total = tree.pointsUnknown
    ? Infinity
    : Math.max(tree.points - pointsUsed(tree, asked.placed), 0)
  let room = Math.min(total, asked.limit ?? Infinity)
  const said = new Map<number, WantedPoint>()
  for (const one of [...asked.wanted, ...(asked.inOrder ?? [])]) {
    if (tree.nodes[String(one.point)] && !said.has(one.point)) {
      said.set(one.point, one)
    }
  }
  const taken = new Set<number>()
  const stepOf = (point: number, isAim: boolean): AtlasStep => {
    const own = said.get(point)
    const ready = paid.has(point) ? undefined : asked.pick?.(point)
    const option = own?.option ?? ready?.option
    // The ready reason is of the ready option.
    const reason = own?.reason ?? (option === ready?.option ? ready?.reason : undefined)
    return {
      point,
      ...(option === undefined ? {} : { option }),
      ...(reason === undefined ? {} : { reason }),
      ...(isAim || own ? {} : { onTheWay: true as const })
    }
  }
  const leftOut: RouteMade['leftOut'][number][] = []
  const late = asked.late ?? new Set<number>()
  const reach = reachWithLate(tree, placed, late)
  /** The way to the point, when it fits; it is then taken. */
  const take = (id: number, tellsOut: boolean): readonly number[] => {
    const way = reach.wayTo(id)
    const cost = way ? priceOf(way) : 0
    if (!way || cost > room) {
      if (tellsOut) {
        leftOut.push({ point: id, why: way ? 'no-room' : 'no-path', cost })
      }
      return []
    }
    room -= cost
    reach.join(way)
    return way
  }
  const steps = (way: readonly number[], aim: number): AtlasStep[] =>
    way.flatMap((id) => {
      if (taken.has(id)) {
        return []
      }
      taken.add(id)
      return [stepOf(id, id === aim)]
    })

  // A point the person has already comes back only for an option they did not say.
  const optionLeft = ({ point, option }: WantedPoint): boolean =>
    option !== undefined &&
    asked.options[String(point)] !== option &&
    tree.nodes[String(point)]?.options.some(({ id }) => id === option) === true
  const toChange = asked.wanted.filter(
    (one) => said.get(one.point) === one && has.has(one.point) && optionLeft(one)
  )
  const wanted = [...new Set(asked.wanted.map(({ point }) => point))].filter(
    (id) => said.has(id) && !has.has(id)
  )
  const chosen = new Set<number>()
  const aims = wanted.filter((id) => {
    const before = leftOut.length
    take(id, true).forEach((point) => chosen.add(point))
    return leftOut.length === before
  })
  const first: AtlasStep[] = toChange.map(({ point }) => stepOf(point, true))
  first.push(...byWorth(within(tree, new Set([...has, ...chosen])), aims, placed, late, steps))

  const after: AtlasStep[] = []
  for (const { point } of asked.inOrder ?? []) {
    if (said.has(point) && !has.has(point) && !taken.has(point)) {
      after.push(...steps(take(point, true), point))
    }
  }
  if (asked.rest) {
    after.push(...theRest(tree, reach, asked.rest, (id) => steps(take(id, false), id)))
  }
  const cost = priceOf([...first, ...after].map(({ point }) => point))
  return { first, after, cost, leftOut }
}

function byWorth(
  tree: AtlasGraph,
  aims: readonly number[],
  placed: readonly number[],
  late: ReadonlySet<number>,
  steps: (way: readonly number[], aim: number) => AtlasStep[]
): AtlasStep[] {
  const reach = reachWithLate(tree, placed, late)
  const left = new Map(aims.map((id, index) => [id, aims.length * 2 - index]))
  const made: AtlasStep[] = []
  while (left.size > 0) {
    let best: { id: number; way: readonly number[]; worth: number } | undefined
    for (const [id, weight] of left) {
      const way = reach.wayTo(id) ?? []
      const worth = weight / Math.max(pointsUsed(tree, way), 0.5)
      if (!best || worth > best.worth) {
        best = { id, way, worth }
      }
    }
    if (!best) {
      break
    }
    made.push(...steps(best.way, best.id))
    reach.join(best.way)
    left.delete(best.id)
  }
  return made
}

/** Every point still out: the big ones by what they give for their price, then the small ones. */
function theRest(
  tree: AtlasGraph,
  reach: AtlasReach,
  worth: (id: number) => number,
  take: (id: number) => AtlasStep[]
): AtlasStep[] {
  const made: AtlasStep[] = []
  const nodes = Object.values(tree.nodes)
  for (const isBig of [true, false]) {
    const left = new Set(
      nodes
        .filter(({ point }) => (point === 'notable' || point === 'choice') === isBig)
        .map(({ id }) => id)
    )
    while (left.size > 0) {
      let best: { id: number; value: number } | undefined
      for (const id of left) {
        const way = reach.wayTo(id)
        if (!way || way.length === 0) {
          left.delete(id)
          continue
        }
        const value = worth(id) / Math.max(pointsUsed(tree, way), 0.5)
        if (!best || value > best.value) {
          best = { id, value }
        }
      }
      if (best) {
        left.delete(best.id)
        made.push(...take(best.id))
      }
    }
  }
  return made
}

/** The steps with this point after the next ones that do without it, for one the game does not let
 *  the person take yet. The same steps when none of them does. */
export function postponed(
  tree: AtlasGraph,
  steps: readonly AtlasStep[],
  placed: readonly number[],
  point: number,
  after = 3
): readonly AtlasStep[] {
  const blocked = steps.find((step) => step.point === point)
  const has = new Set([...tree.starts, ...placed])
  const ahead: AtlasStep[] = []
  const behind: AtlasStep[] = []
  let gone = 0
  for (const step of steps) {
    if (step === blocked) {
      continue
    }
    const isPlaced = has.has(step.point)
    const canGo = tree.nodes[String(step.point)]?.edges.some((next) => has.has(next)) === true
    if (isPlaced || (canGo && gone < after)) {
      gone += isPlaced ? 0 : 1
      has.add(step.point)
      ahead.push(step)
    } else {
      behind.push(step)
    }
  }
  return blocked && gone > 0 ? [...ahead, blocked, ...behind] : steps
}
