import type { Poe2CompactTree } from '../tree'
import { graphIn, reached, startsOf, wayTo, type Graph } from './points-ahead'

type Held = {
  readonly tree: Poe2CompactTree
  /** What the screen shows as taken. */
  readonly held: readonly number[]
}

/** The ascendancy's points hang from a beginning of their own. */
function sideOf(graph: Graph, id: number) {
  const isInner = (one: number): boolean => graph.node(one)?.ascendancy !== undefined
  const side = isInner(id) ? ('ascendancy' as const) : ('tree' as const)
  return {
    only: (ids: readonly number[]): readonly number[] =>
      ids.filter((one) => isInner(one) === isInner(id)),
    startsOf: (ids: readonly number[]): ReadonlySet<number> => startsOf(graph, ids, side)
  }
}

/** What becomes the person's when they mark this point: it, and the points that lead to it. */
export function wayUpTo(
  id: number,
  on: Held & {
    /** Of `held`, those the game or the person named: the rest stand for a number typed. */
    readonly named: readonly number[]
    /** What is still to take, in order. */
    readonly way: readonly number[]
    /** The points of each stage, first those of the stage to go by: the way may change from one to another. */
    readonly build: readonly (readonly number[])[]
  }
): readonly number[] {
  const { held, named, way, build } = on
  const graph = graphIn(on.tree)
  const side = sideOf(graph, id)
  const starts = side.startsOf(side.only([...build.flat(), ...held, id]))
  const find = (has: readonly number[], through: readonly number[]): readonly number[] | null =>
    wayTo(
      graph,
      new Set([...starts, ...side.only(has)]),
      new Set([...side.only(through), id]),
      (one) => one === id
    )
  const before = way.slice(0, Math.max(0, way.indexOf(id)))
  const ways = [before, ...build.filter((stage) => stage.includes(id)), build.flat()]
  const found = held.includes(id)
    ? []
    : ways.reduce<readonly number[] | null>((way, points) => way ?? find(held, points), null)
  const next = found ?? [id]
  const isNamed = new Set(named)
  const supposed = held.filter((one) => !isNamed.has(one))
  return supposed.length > 0 ? (find(named, [...supposed, ...next]) ?? next) : next
}

/** What the person lets go of with this point: it, and what hung only from it. */
export function heldWithout(id: number, { tree, held }: Held): readonly number[] {
  if (!held.includes(id)) {
    return []
  }
  const graph = graphIn(tree)
  const side = sideOf(graph, id)
  const mine = side.only(held)
  const starts = side.startsOf(mine)
  const after = reached(graph, starts, new Set(mine.filter((one) => one !== id)))
  const before = reached(graph, starts, new Set(mine))
  return [id, ...[...before].filter((one) => one !== id && !after.has(one))]
}

/** The points a number stands for, in the order to suppose them: never one the person let go, and last
 *  what only hangs from those. */
export function supposedFrom(
  order: readonly number[],
  { tree, held, dropped = [] }: Held & { readonly dropped?: readonly number[] }
): readonly number[] {
  if (dropped.length === 0) {
    return order
  }
  const out = new Set(dropped)
  const free = order.filter((id) => !out.has(id))
  const graph = graphIn(tree)
  const near = reached(
    graph,
    [...startsOf(graph, [...held, ...order], 'tree'), ...held],
    new Set(free)
  )
  return [...free.filter((id) => near.has(id)), ...free.filter((id) => !near.has(id))]
}
