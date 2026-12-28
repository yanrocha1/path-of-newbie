import type { AtlasGraph, AtlasPlan, AtlasStep } from './atlas-types'

export function isAtlasPoint(tree: AtlasGraph, id: number): boolean {
  return tree.nodes[String(id)] !== undefined
}

function neighbours(tree: AtlasGraph, id: number): readonly number[] {
  return tree.nodes[String(id)]?.edges ?? []
}

/** The game gives the starts and the free points. */
function costOf(tree: AtlasGraph, id: number): number {
  const kind = tree.nodes[String(id)]?.point
  return kind === undefined || kind === 'start' || kind === 'free' ? 0 : 1
}

export function pointsUsed(tree: AtlasGraph, ids: Iterable<number>): number {
  let used = 0
  for (const id of new Set(ids)) {
    used += costOf(tree, id)
  }
  return used
}

/** The ones a path of the others ties to a start, in the order they came. */
export function connectedPoints(tree: AtlasGraph, ids: readonly number[]): readonly number[] {
  const wanted = new Set(ids)
  const reached = new Set(tree.starts)
  const queue = [...tree.starts]
  for (let id = queue.pop(); id !== undefined; id = queue.pop()) {
    for (const next of neighbours(tree, id)) {
      if (wanted.has(next) && !reached.has(next)) {
        reached.add(next)
        queue.push(next)
      }
    }
  }
  const starts = new Set(tree.starts)
  return ids.filter((id) => reached.has(id) && !starts.has(id))
}

/** Taking a point out takes the ones only it held. The ones on `placed` hold the others and stay. */
export function withoutPoint(
  tree: AtlasGraph,
  ids: readonly number[],
  id: number,
  placed: readonly number[] = []
): readonly number[] {
  const others = ids.filter((other) => other !== id)
  const tied = new Set(connectedPoints(tree, [...placed, ...ids]))
  const still = new Set(connectedPoints(tree, [...placed, ...others]))
  // One that was already loose is not this point's doing.
  return others.filter((other) => still.has(other) || !tied.has(other))
}

/**
 * The cheapest points to place, in order, to have this one; null when no path leads there. Going
 * through a point of `paid` costs nothing.
 */
export function pathTo(
  tree: AtlasGraph,
  placed: Iterable<number>,
  target: number,
  paid?: ReadonlySet<number>
): readonly number[] | null {
  const have = placed instanceof Set ? placed : new Set(placed)
  const isReached = (id: number): boolean => have.has(id) || tree.starts.includes(id)
  if (isReached(target)) {
    return []
  }
  if (!isAtlasPoint(tree, target)) {
    return null
  }
  const costHere = (id: number): number => (paid?.has(id) ? 0 : costOf(tree, id))
  const cost = new Map([[target, costHere(target)]])
  const towards = new Map<number, number>()
  // One round for each price, so the cheapest way is the first to arrive.
  let round = [target]
  while (round.length > 0) {
    const dearer: number[] = []
    // The round grows while it is read: a free point costs the same as the one before it.
    for (const id of round) {
      const around = neighbours(tree, id)
      if (around.some(isReached)) {
        const path: number[] = []
        for (let step: number | undefined = id; step !== undefined; step = towards.get(step)) {
          path.push(step)
        }
        return path
      }
      for (const next of around) {
        const more = costHere(next)
        const total = (cost.get(id) ?? 0) + more
        if (total < (cost.get(next) ?? Infinity)) {
          cost.set(next, total)
          towards.set(next, id)
          ;(more === 0 ? round : dearer).push(next)
        }
      }
    }
    round = dearer
  }
  return null
}

/** What is surely placed between the placed points and this one, in order: null when there is more than
 *  one way there, or none. Nothing goes through `barred`. */
export function onlyWayTo(
  tree: AtlasGraph,
  placed: readonly number[],
  target: number,
  barred: ReadonlySet<number>
): readonly number[] | null {
  const have = new Set([...tree.starts, ...connectedPoints(tree, placed)])
  const loose = new Set(placed)
  if (have.has(target)) {
    return []
  }
  const wayWithout = (shut?: number): readonly number[] | null => {
    const from = new Map<number, number>([[target, target]])
    for (const id of from.keys()) {
      if (id !== target && have.has(id)) {
        const way: number[] = []
        for (let step = from.get(id)!; step !== target; step = from.get(step)!) {
          way.push(step)
        }
        return way
      }
      for (const next of neighbours(tree, id)) {
        const isOpen = have.has(next) || loose.has(next) || !barred.has(next)
        if (!from.has(next) && next !== shut && isOpen && isAtlasPoint(tree, next)) {
          from.set(next, id)
        }
      }
    }
    return null
  }
  const missing = wayWithout()?.filter((id) => !loose.has(id))
  return missing?.every((id) => wayWithout(id) === null) ? missing : null
}

/** For each point, what to place to have it after all before it: nothing when it is there. */
export function waysTo(
  tree: AtlasGraph,
  points: readonly number[],
  placed: readonly number[],
  paid?: ReadonlySet<number>
): readonly (readonly number[])[] {
  const have = new Set(placed)
  return points.map((point) => {
    const way = pathTo(tree, have, point, paid) ?? [point]
    for (const id of way) {
      have.add(id)
    }
    return way
  })
}

/** The points in an order where each touches one before it, with the missing ones between them. */
export function linkedPoints(
  tree: AtlasGraph,
  points: readonly number[],
  placed: readonly number[]
): readonly number[] {
  const ways = waysTo(tree, points, placed)
  return [...new Set(points.flatMap((point, index) => [...(ways[index] ?? []), point]))]
}

export function planSteps(plan: AtlasPlan | null): readonly AtlasStep[] {
  return plan?.parts.flatMap((part) => part.steps) ?? []
}

/** What the plan still asks for, in its order: a point to place, or the option of a placed one. */
export function stepsLeft(
  tree: AtlasGraph,
  steps: readonly { readonly point: number; readonly option?: string | null }[],
  now: {
    readonly placed: readonly number[]
    readonly options: Readonly<Record<string, string>>
    /** Placed by the game, which never says the option: it is not waited for. */
    readonly told?: readonly number[]
    /** Taken by another character who may share this Atlas: nobody takes them again. */
    readonly held?: readonly number[]
  }
): readonly number[] {
  const done = new Set([...tree.starts, ...now.placed])
  const held = new Set(now.held)
  return steps
    .filter(({ point, option }) => {
      const node = tree.nodes[String(point)]
      // An option this version does not have can never be chosen, so it is not waited for.
      const asks = option != null && node?.options.some(({ id }) => id === option) === true
      const isAsked = asks && !Object.hasOwn(now.options, point) && !now.told?.includes(point)
      return node && (done.has(point) ? isAsked : !held.has(point))
    })
    .map(({ point }) => point)
}

/** The placed points where the person said another option than the one the plan asks for. */
export function optionsApart(
  tree: AtlasGraph,
  steps: readonly { readonly point: number; readonly option?: string | null }[],
  now: { readonly placed: readonly number[]; readonly options: Readonly<Record<string, string>> }
): readonly { readonly point: number; readonly asked: string; readonly chosen: string }[] {
  return steps.flatMap(({ point, option }) => {
    const chosen = Object.hasOwn(now.options, point) ? now.options[point] : undefined
    const has = (id: string): boolean =>
      tree.nodes[String(point)]?.options.some((one) => one.id === id) === true
    return option != null &&
      chosen !== undefined &&
      chosen !== option &&
      now.placed.includes(point) &&
      has(option)
      ? [{ point, asked: option, chosen }]
      : []
  })
}
