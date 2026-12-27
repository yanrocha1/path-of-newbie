import type { AtlasGraph } from './atlas-types'

/** How far every point is from the ones a person has, kept up to date as more join. */
export type AtlasReach = {
  /** What to place, in order, to have the point; null when no path leads there. */
  readonly wayTo: (id: number) => readonly number[] | null
  readonly costOf: (id: number) => number
  readonly join: (ids: readonly number[]) => void
  readonly copy: () => AtlasReach
}

type Shape = {
  readonly ids: readonly number[]
  readonly index: ReadonlyMap<number, number>
  readonly edges: readonly (readonly number[])[]
  readonly costs: Uint8Array
}

type State = { readonly have: Uint8Array; readonly far: Float64Array; readonly from: Int32Array }

function reachOf(shape: Shape, state: State): AtlasReach {
  const { ids, index, edges, costs } = shape
  const { have, far, from } = state
  return {
    wayTo(id) {
      const target = index.get(id)
      if (target === undefined || far[target] === Infinity) {
        return null
      }
      const way: number[] = []
      for (let at = target; !have[at]; at = from[at] ?? 0) {
        way.push(ids[at] ?? id)
      }
      return way.toReversed()
    },
    costOf: (id) => costs[index.get(id) ?? -1] ?? 0,
    join(joined) {
      let round: number[] = []
      for (const id of joined) {
        const at = index.get(id)
        if (at !== undefined && !have[at]) {
          have[at] = 1
          far[at] = 0
          round.push(at)
        }
      }
      // One round for each price; only the points that got nearer are looked at again.
      for (let price = 0; round.length > 0; price += 1) {
        const dearer: number[] = []
        for (const at of round) {
          if (far[at] !== price) {
            continue
          }
          for (const next of edges[at] ?? []) {
            const more = costs[next] ?? 0
            if (price + more < (far[next] ?? 0)) {
              far[next] = price + more
              from[next] = at
              ;(more === 0 ? round : dearer).push(next)
            }
          }
        }
        round = dearer
      }
    },
    copy: () => reachOf(shape, { have: have.slice(), far: far.slice(), from: from.slice() })
  }
}

/** Reads the tree once. `pathTo` answers one question; this one is for thousands. */
export function atlasReach(tree: AtlasGraph, placed: readonly number[]): AtlasReach {
  const nodes = Object.values(tree.nodes)
  const ids = nodes.map(({ id }) => id)
  const index = new Map(ids.map((id, at) => [id, at]))
  const reach = reachOf(
    {
      ids,
      index,
      edges: nodes.map((node) => node.edges.flatMap((id) => index.get(id) ?? [])),
      // The game gives the starts and the free points.
      costs: Uint8Array.from(nodes, ({ point }) => (point === 'start' || point === 'free' ? 0 : 1))
    },
    {
      have: new Uint8Array(ids.length),
      far: new Float64Array(ids.length).fill(Infinity),
      from: new Int32Array(ids.length)
    }
  )
  reach.join([...tree.starts, ...placed])
  return reach
}

/** The same, going through a `late` point only when there is no other way, whatever it costs. */
export function reachWithLate(
  tree: AtlasGraph,
  placed: readonly number[],
  late: ReadonlySet<number>
): AtlasReach {
  const whole = atlasReach(tree, placed)
  const has = new Set(placed)
  const isLate = (id: number): boolean => late.has(id) && !has.has(id)
  if (![...late].some(isLate)) {
    return whole
  }
  const nodes = Object.entries(tree.nodes).filter(([, { id }]) => !isLate(id))
  return firstOf(atlasReach({ ...tree, nodes: Object.fromEntries(nodes) }, placed), whole)
}

const firstOf = (early: AtlasReach, whole: AtlasReach): AtlasReach => ({
  wayTo: (id) => early.wayTo(id) ?? whole.wayTo(id),
  costOf: whole.costOf,
  join(ids) {
    early.join(ids)
    whole.join(ids)
  },
  copy: () => firstOf(early.copy(), whole.copy())
})
