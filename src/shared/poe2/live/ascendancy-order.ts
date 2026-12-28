import { treeIn, type Poe2Build } from '../build'
import type { Poe2CompactTree } from '../tree'
import { isChosenInside, isFreePoint } from './free-ascendancy-points'
import { graphIn, reached, type Graph } from './points-ahead'
import { pathStages } from './said-points'
import { orderOf, pointsOf } from './way-ahead'

// The one place that says in which order the points of the ascendancy are taken: the tree, the map of
// the Playing tab and the AI all read it here.

export const POINTS_EACH_ASCENSION = 2
export const MOST_ASCENDANCY_POINTS = 8

export type AscendancyPlace = {
  readonly id: number
  /** From 1 to 8, as they are taken; what is chosen inside another point has the place of that one. */
  readonly place: number
  /** Which of the campaign's four ascensions gives it. */
  readonly ascension: number
  readonly inside?: number
}

export type AscendancyOrder = {
  /** Only those the build leaves no doubt about, less the ones already taken. */
  readonly places: readonly AscendancyPlace[]
  /** Still to take, with no place the build is sure of. */
  readonly unsaid: readonly number[]
  /** Those of the build the person has. */
  readonly taken: readonly number[]
  /** The one to take now: null with none left, or when the build does not say which. */
  readonly next: number | null
}

type Steps = readonly (readonly number[])[]

const holds = (all: readonly number[], some: readonly number[]): boolean =>
  some.every((id) => all.includes(id))

/** What the build adds at each step. Without an order of its own, the whole is one step. */
function stepsOf(
  build: Poe2Build,
  tree: Poe2CompactTree,
  isOf: (id: number) => boolean
): Steps | null {
  const spec = treeIn(build, build.sets.activeTreeIndex)
  const saved = spec?.treeVersion === tree.version ? [...pointsOf(spec)].filter(isOf) : null
  const plan = orderOf(build)?.points.filter(({ node }) => isOf(node)) ?? []
  if (plan.length > 0) {
    const end = Math.max(...plan.map(({ to }) => to))
    return plan.filter(({ to }) => to === end).map(({ node }) => [node])
  }
  const stages = pathStages(build)
    .map(({ level, points }) => ({ level, points: points.filter(isOf) }))
    .filter(({ points }) => points.length > 0)
  const last = stages.at(-1)
  // Lists with no levels that do not grow are other ways to play, and not one after the other.
  const isInOrder = stages.slice(1).every(({ level, points }, at) => {
    const before = stages[at]!
    return (
      holds(points, before.points) ||
      (level !== null && before.level !== null && level > before.level)
    )
  })
  if (!last || !isInOrder) {
    return saved && saved.length > 0 ? [saved] : null
  }
  // What a later stage gives back has no place in the way to it.
  return stages.map(({ points }) => points.filter((id) => last.points.includes(id)))
}

/** For each point, those that must come before it, whichever way one walks; null when none leads there. */
function needed(
  graph: Graph,
  held: ReadonlySet<number>,
  wanted: readonly number[]
): (id: number) => ReadonlySet<number> | null {
  const all = new Set(wanted)
  const whole = reached(graph, held, all)
  const lostWithout = new Map(
    wanted.map((id) => {
      const others = reached(graph, held, new Set(wanted.filter((other) => other !== id)))
      return [id, new Set([...whole].filter((other) => other !== id && !others.has(other)))]
    })
  )
  return (id) =>
    whole.has(id) ? new Set(wanted.filter((other) => lostWithout.get(other)!.has(id))) : null
}

type AscendancyAsked = {
  readonly build: Poe2Build
  readonly tree: Poe2CompactTree
  readonly taken: readonly number[] | null
}

/** The order of the ascendancy's points for this person; `taken` is null while nobody knows theirs.
 *  Null when the build has none, or is not of the person's ascendancy. */
export function ascendancyOrder({ build, tree, taken }: AscendancyAsked): AscendancyOrder | null {
  const graph = graphIn(tree)
  const { version } = tree
  const ofPoint = (id: number): string | undefined => {
    const node = graph.node(id)
    return node?.kind === 'ascendancy-start' ? undefined : node?.ascendancy
  }
  const { activeTreeIndex, trees } = build.sets
  const listed = [activeTreeIndex, ...trees.map(({ index }) => index)].flatMap((index) => {
    const spec = treeIn(build, index)
    return spec?.treeVersion === tree.version ? [...pointsOf(spec)] : []
  })
  const own = listed.map(ofPoint).find(Boolean)
  const has = (taken ?? []).filter(ofPoint)
  const isOf = (id: number): boolean => own !== undefined && ofPoint(id) === own
  const steps = stepsOf(build, tree, isOf)
  if (!own || !steps || has.some((id) => !isOf(id))) {
    return null
  }
  const isInside = (id: number): boolean => isChosenInside(id, version)
  const isFree = (id: number): boolean => isFreePoint(id, version)
  const costs = (id: number): boolean => !isInside(id) && !isFree(id)
  const starts = Object.values(tree.nodes)
    .filter(({ kind, ascendancy }) => kind === 'ascendancy-start' && ascendancy === own)
    .map(({ id }) => id)
  const free = Object.values(tree.nodes).filter(({ id }) => isOf(id) && isFree(id))
  // A file may leave out the free ones, and in some ascendancies every way begins at one.
  const begins = reached(graph, starts, new Set(free.map(({ id }) => id)))
  const held = new Set([...begins, ...has])
  let count = has.filter(costs).length
  const isNow = count + 1
  const places: AscendancyPlace[] = []
  const unsaid: number[] = []
  for (const step of steps) {
    const wanted = step.filter((id) => !held.has(id))
    const paid = wanted.filter(costs)
    const before = needed(graph, held, wanted)
    const placed = new Map<number, number>()
    for (const id of paid) {
      const first = before(id)
      const after = paid.filter((other) => before(other)?.has(id))
      const place = count + [...(first ?? [])].filter(costs).length + 1
      const isSure =
        first !== null && [...first].filter(costs).length + after.length === paid.length - 1
      if (isSure && place <= MOST_ASCENDANCY_POINTS) {
        placed.set(id, place)
        places.push({ id, place, ascension: Math.ceil(place / POINTS_EACH_ASCENSION) })
      } else {
        unsaid.push(id)
      }
    }
    for (const id of wanted.filter(isInside)) {
      if (graph.near(id).some((other) => held.has(other) && costs(other) && isOf(other))) {
        continue
      }
      // Its own point is the last that must come before it.
      const inside = graph.near(id).find((other) => before(id)?.has(other) && costs(other))
      const place = inside === undefined ? undefined : placed.get(inside)
      if (place !== undefined) {
        places.push({ id, place, ascension: Math.ceil(place / POINTS_EACH_ASCENSION), inside })
      } else {
        unsaid.push(id)
      }
    }
    count += paid.length
    wanted.forEach((id) => held.add(id))
  }
  places.sort((one, other) => one.place - other.place)
  return {
    places,
    unsaid,
    taken: has.filter((id) => steps.flat().includes(id)),
    next: (taken && places.find(({ id, place }) => place === isNow && costs(id))?.id) ?? null
  }
}

/** The same order in the words of the game, for the AI to say what the screen shows. */
export function ascendancySaid(asked: AscendancyAsked): object {
  const order = ascendancyOrder(asked)
  const nameOf = (id: number): string => asked.tree.nodes[String(id)]?.name ?? String(id)
  return !order || order.places.length + order.unsaid.length === 0
    ? {}
    : {
        ascendancyOrder: order.places.map(({ id, place, ascension, inside }) => ({
          point: nameOf(id),
          place,
          ascension,
          ...(inside === undefined ? {} : { chosenInside: nameOf(inside) })
        })),
        ...(order.unsaid.length > 0
          ? { ascendancyOrderNotToldByTheBuild: order.unsaid.map(nameOf) }
          : {}),
        ...(asked.taken
          ? {
              ascendancyOrderIsOf:
                'what this player still lacks, counting what they have: go by it, and not by the one in the data of the build'
            }
          : {})
      }
}
