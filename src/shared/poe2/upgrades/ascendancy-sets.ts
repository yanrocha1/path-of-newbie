export type AscendancyNode = {
  readonly id: number
  readonly notable: boolean
  readonly links: readonly number[]
  /** Comes with the ascendancy, without taking a point. */
  readonly free: boolean
  /** May be picked: PoB2 sees all it does, or it is already taken. */
  readonly pickable: boolean
}

/** Every set of notables that the points reach, with the path of each one, leaving out the ones that
 *  still have room for another notable. */
export function ascendancySets(
  start: number,
  nodes: readonly AscendancyNode[],
  points: number
): readonly (readonly number[])[] {
  const byId = new Map(nodes.map((node) => [node.id, node]))
  const free = nodes.filter((node) => node.free).map(({ id }) => id)
  const cost = (set: ReadonlySet<number>): number =>
    [...set].filter((id) => !byId.get(id)?.free).length

  const pathTo = (target: AscendancyNode, taken: ReadonlySet<number>): number[] | null => {
    const from = new Map<number, number>()
    const queue = [target.id]
    for (const id of queue) {
      for (const next of byId.get(id)?.links ?? []) {
        if (next === start || taken.has(next)) {
          const path = [id]
          while (path[0] !== target.id) {
            path.unshift(from.get(path[0])!)
          }
          return path
        }
        const node = byId.get(next)
        if (node && !from.has(next) && next !== target.id && (node.pickable || !node.notable)) {
          from.set(next, id)
          queue.push(next)
        }
      }
    }
    return null
  }

  const found = new Map<string, readonly number[]>()
  const visited = new Set<string>()
  const grow = (set: ReadonlySet<number>): void => {
    const key = [...set].toSorted((a, b) => a - b).join()
    if (visited.has(key)) {
      return
    }
    visited.add(key)
    let full = true
    for (const node of nodes) {
      if (node.notable && node.pickable && !set.has(node.id)) {
        const path = pathTo(node, set)
        const more = path && new Set([...set, ...path])
        if (more && cost(more) <= points) {
          full = false
          grow(more)
        }
      }
    }
    if (full && cost(set) > 0) {
      found.set(key, [...set])
    }
  }
  grow(new Set(free))
  return [...found.values()]
}
