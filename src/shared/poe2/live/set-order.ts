import type { Poe2TreeNode } from '../tree'
import { graphIn } from './points-ahead'
import {
  countSets,
  keyOf,
  put,
  standing,
  unitsOf,
  without,
  type Ground,
  type Placed,
  type PointIn,
  type SetId
} from './weapon-sets'

const plainOf = (placed: Placed): Placed => new Map([...placed.keys()].map((id) => [id, 0]))

/** What was joined and no longer is, set by set and also in the plain tree: a point supposed in the wrong
 *  set still hangs from somewhere in the game. */
function fallen({ tree, starts }: Ground, before: Placed, after: Placed): readonly PointIn[] {
  const stood = standing(tree, before, starts)
  const bySet = new Set(standing(tree, after, starts).loose.filter(stood.has).map(keyOf))
  if (stood.loose.length === 0) {
    // All of it stands by the sets, which is more than standing in the plain tree.
    return unitsOf(after).filter((one) => bySet.has(keyOf(one)))
  }
  const wasIn = standing(tree, plainOf(before), starts)
  const cut = new Set(standing(tree, plainOf(after), starts).loose.filter(wasIn.has).map(keyOf))
  return unitsOf(after).filter((one) => bySet.has(keyOf(one)) || cut.has(keyOf({ ...one, set: 0 })))
}

/** What giving this one back leaves loose, with all that those were holding in their turn. */
export function fallsWith(ground: Ground, placed: Placed, one: PointIn): readonly PointIn[] {
  const all: PointIn[] = []
  let now = without(placed, one)
  for (let more = fallen(ground, placed, now); more.length > 0;) {
    all.push(...more)
    now = more.reduce(without, now)
    more = fallen(ground, placed, now)
  }
  return all
}

/** The point and what hangs only from it, the farthest first: given back in this order, nothing is ever
 *  left loose. */
export function backWith(ground: Ground, placed: Placed, one: PointIn): readonly PointIn[] {
  return backInOrder(ground, placed, [...fallsWith(ground, placed, one), one])
}

/** These, each before what it hangs from. */
export function backInOrder(
  ground: Ground,
  placed: Placed,
  all: readonly PointIn[]
): readonly PointIn[] {
  const left = [...all]
  const order: PointIn[] = []
  let now = placed
  while (left.length > 0) {
    const at = left.findIndex((one) => isSafe(ground, now, one))
    if (at === -1) {
      // What is to stay hangs from them: who asks has to look at it.
      return [...order, ...left]
    }
    const [one] = left.splice(at, 1)
    now = without(now, one!)
    order.push(one!)
  }
  return order
}

/** The point, out of every set, and all that hangs only from it: the farthest first, as the game lets
 *  them be given back. */
export function leavingIn(ground: Ground, placed: Placed, id: number): readonly number[] {
  const left = new Map(placed)
  const gone = [id]
  for (const one of gone) {
    left.delete(one)
    for (const loose of fallen(ground, placed, left)) {
      if (!gone.includes(loose.id)) {
        gone.push(loose.id)
      }
    }
  }
  const units = gone.flatMap((one) => unitsOf(new Map([[one, placed.get(one) ?? 0]])))
  return [...new Set(backInOrder(ground, placed, units).map((one) => one.id))]
}

/** Whether giving this one back leaves everything else as joined as it is. */
export const isSafe = (ground: Ground, placed: Placed, one: PointIn): boolean =>
  fallsWith(ground, placed, one).length === 0

/** The shortest way through these to one of those wanted, from what stands. */
export function wayThrough(
  { tree, starts }: Ground,
  placed: Placed,
  through: readonly PointIn[],
  isWanted: (one: PointIn) => boolean
): readonly PointIn[] | null {
  const graph = graphIn(tree)
  const stands = standing(tree, placed, starts)
  const byId = new Map<number, PointIn[]>()
  through.forEach((one) => byId.set(one.id, [...(byId.get(one.id) ?? []), one]))
  const cameFrom = new Map<string, PointIn | null>()
  const queue: PointIn[] = []
  for (const one of through) {
    if (stands.canHold(one)) {
      cameFrom.set(keyOf(one), null)
      queue.push(one)
    }
  }
  for (const one of queue) {
    if (isWanted(one)) {
      const way: PointIn[] = []
      for (let at: PointIn | null = one; at; at = cameFrom.get(keyOf(at)) ?? null) {
        way.unshift(at)
      }
      return way
    }
    for (const id of graph.near(one.id)) {
      for (const next of byId.get(id) ?? []) {
        if (!cameFrom.has(keyOf(next)) && (one.set === 0 || one.set === next.set)) {
          cameFrom.set(keyOf(next), one)
          queue.push(next)
        }
      }
    }
  }
  return null
}

/** What one point of the levels pays: a point of any weapon, or one in each set. */
export type PointStep = {
  readonly put: readonly PointIn[]
  /** Zero when the slot was already paid with one of the other set. */
  readonly points: 0 | 1
  /** No way to it in the game's tree as the app knows it. */
  readonly isLoose?: boolean
  /** Its set has no place left: something of it has to be given back first. */
  readonly isShut?: boolean
}

/** How many more points each of the two sets can hold. */
export type Room = readonly [one: number, two: number]

const isGoal = (node: Poe2TreeNode | undefined): boolean =>
  node?.kind === 'notable' || node?.kind === 'keystone' || node?.kind === 'jewel'

/** What it costs, when the game has `lead` more points in set 1 than supposed, next to set 2. */
export const costWith = (placed: Placed, lead = 0): number => {
  const { every, one, two } = countSets(placed)
  return every + Math.max(one + lead, two)
}

/** The set with an empty slot already paid with one of the other: filling it costs nothing. */
function paidSet(placed: Placed, lead: number): SetId {
  const { two, one: supposed } = countSets(placed)
  const one = supposed + lead
  return one > two ? 2 : two > one ? 1 : 0
}

/** The points to put, in steps that each hang from what is there. What costs nothing comes first, then
 *  the order given while it can be walked; without one, the nearest big point each time. */
export function putInOrder(
  ground: Ground,
  placed: Placed,
  all: readonly PointIn[],
  {
    isOrdered = false,
    first = [],
    room = [Infinity, Infinity],
    lead = 0
  }: {
    readonly isOrdered?: boolean
    /** Before any other, once within reach. */
    readonly first?: readonly number[]
    readonly room?: Room
    readonly lead?: number
  } = {}
): readonly PointStep[] {
  const { tree, starts } = ground
  const open = [Infinity, ...room]
  let now = placed
  let left = [...all]
  const steps: PointStep[] = []
  const costOf = (one: PointIn): number => costWith(put(now, one), lead) - costWith(now, lead)
  const take = (one: PointIn): PointIn => {
    left = left.filter((other) => other !== one)
    now = put(now, one)
    open[one.set]! -= 1
    return one
  }
  const fits = ({ set }: PointIn): boolean => open[set]! > 0
  const wayIn = (some: readonly PointIn[]): readonly PointIn[] =>
    wayThrough(ground, now, some, ({ id }) => isGoal(tree.nodes[String(id)])) ??
    wayThrough(ground, now, some, () => true) ??
    []
  let way: readonly PointIn[] = []
  /** The next of these, by the order or on the way to a big one. */
  const nextOf = (
    some: readonly PointIn[],
    canHold: (one: PointIn) => boolean
  ): PointIn | undefined => {
    if (isOrdered) {
      return some.find(canHold)
    }
    way = way.filter((one) => some.includes(one))
    way = way[0] && canHold(way[0]) ? way : wayIn(some)
    return way[0]
  }
  while (left.length > 0) {
    const { canHold } = standing(tree, now, starts)
    const some = left.filter(fits)
    const paid = paidSet(now, lead)
    const next =
      first.flatMap((id) => some.find((one) => one.id === id && canHold(one)) ?? [])[0] ??
      (paid === 0
        ? undefined
        : nextOf(
            some.filter(({ set }) => set === paid),
            canHold
          )) ??
      nextOf(some, canHold)
    if (!next) {
      return [
        ...steps,
        ...left.map((one) => ({
          put: [one],
          points: 1 as const,
          isLoose: true,
          ...(!fits(one) && { isShut: true })
        }))
      ]
    }
    const points = costOf(next) > 0 ? 1 : 0
    const step = [take(next)]
    if (next.set !== 0 && points === 1) {
      const after = standing(tree, now, starts)
      const others = left.filter((one) => one.set !== 0 && one.set !== next.set && fits(one))
      const other = nextOf(others, after.canHold)
      if (other && costOf(other) === 0) {
        step.push(take(other))
      }
    }
    steps.push({ put: step.toSorted((a, b) => a.set - b.set), points })
  }
  return steps
}
