import type { Poe2Build, Poe2TreeSpec } from '../build/build-types'
import { CAMPAIGN } from '../leveling/campaign-table'
import type { Poe2CompactTree, Poe2TreeNode } from '../tree'
import { graphIn, startsOf } from './points-ahead'

/** Zero counts with any weapon; the others only with that set in hand. */
export type SetId = 0 | 1 | 2
/** `both`: put once in each set, which the game allows and pays with one point. */
export type Placed = ReadonlyMap<number, SetId | 'both'>
/** One thing to do in the game's tree: a point, in the set chosen there. */
export type PointIn = { readonly id: number; readonly set: SetId }

export const WEAPON_SETS = [1, 2] as const

/** More than this the campaign does not give; its table may not know them all. */
export const MOST_SLOTS = 24

export const hasSets = (
  spec: Pick<Poe2TreeSpec, 'weaponSet1Nodes' | 'weaponSet2Nodes'> | null
): boolean => spec !== null && spec.weaponSet1Nodes.length + spec.weaponSet2Nodes.length > 0

/** Whether any stage of the build asks for points of one set. Without them nothing here is used. */
export const buildHasSets = ({ sets }: Poe2Build): boolean => sets.trees.some(hasSets)

/** Paid with the points of the levels: neither a beginning, nor a trial's, nor the plain art. */
export const isPaid = (node: Poe2TreeNode | undefined): node is Poe2TreeNode =>
  node !== undefined &&
  node.ascendancy === undefined &&
  node.kind !== 'class-start' &&
  node.kind !== 'ascendancy-start' &&
  node.kind !== 'mastery'

/** The game puts these in every set, whatever the file writes. */
export const isAlwaysOfAll = ({ kind }: Poe2TreeNode): boolean =>
  kind === 'keystone' || kind === 'jewel'

/** In which set each paid point of a tree is. */
export function placedIn(tree: Poe2CompactTree, spec: Poe2TreeSpec): Placed {
  const [one, two] = [new Set(spec.weaponSet1Nodes), new Set(spec.weaponSet2Nodes)]
  const placed = new Map<number, SetId | 'both'>()
  for (const id of new Set([...spec.nodes, ...one, ...two])) {
    const node = tree.nodes[String(id)]
    if (isPaid(node)) {
      const inBoth = one.has(id) && two.has(id)
      placed.set(
        id,
        isAlwaysOfAll(node) ? 0 : inBoth ? 'both' : one.has(id) ? 1 : two.has(id) ? 2 : 0
      )
    }
  }
  return placed
}

/** Whether the game lets one choose a set for it. */
export const canBeOfSet = (node: Poe2TreeNode | undefined): boolean =>
  isPaid(node) && !isAlwaysOfAll(node)

/** For each point, the trees that may say its set: the first that has it does. */
export type TreesFor = (id: number) => readonly Placed[]

/** Where the points somebody has are. The game never says it: each is supposed to be where the first of
 *  its trees that has it wants it. */
export function placedAs(
  tree: Poe2CompactTree,
  taken: Iterable<number>,
  trees: readonly Placed[] | TreesFor
): Placed {
  const treesOf = typeof trees === 'function' ? trees : () => trees
  return new Map(
    [...new Set(taken)].flatMap((id) => {
      const node = tree.nodes[String(id)]
      if (!isPaid(node)) {
        return []
      }
      const set = isAlwaysOfAll(node)
        ? 0
        : (treesOf(id)
            .find((one) => one.has(id))
            ?.get(id) ?? 0)
      return [[id, set] as const]
    })
  )
}

export type SetCounts = {
  /** Of any weapon, and used in each set. */
  readonly every: number
  readonly one: number
  readonly two: number
  /** Points of the levels all of that costs: one pays a slot in each set. */
  readonly points: number
}

export function countSets(placed: Placed): SetCounts {
  let [every, one, two] = [0, 0, 0]
  for (const set of placed.values()) {
    every += Number(set === 0)
    one += Number(set === 1 || set === 'both')
    two += Number(set === 2 || set === 'both')
  }
  return { every, one, two, points: every + Math.max(one, two) }
}

/** Points the campaign gives by this level, by its table: nothing tells which ones somebody took. */
const rewardsAt = (level: number): number =>
  CAMPAIGN.rewards.reduce(
    (sum, { level: at, gives }) => sum + (at !== null && at <= level ? (gives.points ?? 0) : 0),
    0
  )

/** The slots each set has: one for each point of the campaign. Whoever spent more than their levels
 *  gave shows how many of those they had. Null while nobody tells the level. */
export const slotsOf = (level: number | null, { one, two, points }: SetCounts): number | null =>
  level === null
    ? null
    : Math.min(MOST_SLOTS, Math.max(rewardsAt(level), points - (level - 1), one, two))

/** The campaign is not played at the very levels of its table. */
const LEVELS_AHEAD = 5
/** The most places somebody of this level may have in a set: a larger number is not of them. */
export const mostSlotsOf = (level: number | null, counts: SetCounts): number =>
  level === null
    ? MOST_SLOTS
    : Math.min(MOST_SLOTS, Math.max(slotsOf(level, counts) ?? 0, rewardsAt(level + LEVELS_AHEAD)))

/** Points of the levels still to spend, by the same guess. */
export const freeAt = (level: number | null, { points }: SetCounts): number =>
  level === null ? 0 : Math.max(0, level - 1 + rewardsAt(level) - points)

export const unitsOf = (placed: Placed): readonly PointIn[] =>
  [...placed].flatMap(([id, set]): PointIn[] =>
    set === 'both' ? WEAPON_SETS.map((one) => ({ id, set: one })) : [{ id, set }]
  )

/** With one more. */
export function put(placed: Placed, { id, set }: PointIn): Placed {
  const before = placed.get(id)
  const isOther = before !== undefined && before !== 0 && set !== 0 && before !== set
  return new Map(placed).set(id, isOther ? 'both' : set)
}

/** With one less. */
export function without(placed: Placed, { id, set }: PointIn): Placed {
  const next = new Map(placed)
  if (placed.get(id) === 'both' && set !== 0) {
    next.set(id, set === 1 ? 2 : 1)
  } else {
    next.delete(id)
  }
  return next
}

export const keyOf = ({ id, set }: PointIn): string => `${id}:${set}`

/** What hangs from the class's beginning. A point of a set hangs from one of any weapon or of its own
 *  set, and one of any weapon never from a set's. */
export type Standing = {
  readonly has: (one: PointIn) => boolean
  /** Whether a point put there would hang from the beginning. */
  readonly canHold: (one: PointIn) => boolean
  /** Those that do not. */
  readonly loose: readonly PointIn[]
}

export function standing(
  tree: Poe2CompactTree,
  placed: Placed,
  starts: Iterable<number>
): Standing {
  const graph = graphIn(tree)
  const begin = new Set(starts)
  /** In which of the two sets each point is reached. */
  const reached = new Map<number, readonly [boolean, boolean]>()
  // One in both sets is there with any weapon, as one of all.
  const isOfAll = (id: number): boolean => {
    const [one, two] = reached.get(id) ?? [false, false]
    const set = placed.get(id)
    return begin.has(id) || (one && two && (set === 0 || set === 'both'))
  }
  const holds = (from: number, set: SetId): boolean =>
    isOfAll(from) || (set !== 0 && reached.get(from)?.[set - 1] === true)
  const queue = [...begin]
  for (const from of queue) {
    for (const id of graph.near(from)) {
      const set = placed.get(id)
      if (set === undefined || begin.has(id)) {
        continue
      }
      const before = reached.get(id) ?? [false, false]
      const isIn = (one: 1 | 2): boolean =>
        before[one - 1]! ||
        (set === 0 ? holds(from, 0) : (set === one || set === 'both') && holds(from, one))
      const next = [isIn(1), isIn(2)] as const
      if (next[0] !== before[0] || next[1] !== before[1]) {
        reached.set(id, next)
        queue.push(id)
      }
    }
  }
  const has = ({ id, set }: PointIn): boolean => {
    const at = reached.get(id)
    return at !== undefined && (set === 0 ? at[0] && at[1] : at[set - 1]!)
  }
  return {
    has,
    canHold: ({ id, set }) => graph.near(id).some((from) => holds(from, set)),
    loose: unitsOf(placed).filter((one) => !has(one))
  }
}

/** Where the class of these points begins. */
export const beginningOf = (
  tree: Poe2CompactTree,
  ...all: readonly Placed[]
): ReadonlySet<number> =>
  startsOf(
    graphIn(tree),
    all.flatMap((placed) => [...placed.keys()]),
    'tree'
  )

export type Ground = { readonly tree: Poe2CompactTree; readonly starts: ReadonlySet<number> }

const covers = (held: SetId | 'both' | undefined, set: SetId | 'both'): boolean =>
  held === set || (held === 'both' && set === 0)

/** The same tree, asking to keep as it is a point somebody has for any weapon and the tree wants once in
 *  each set: it is worth the same, unless each set comes to it by its own side. */
export function asHeld({ tree, starts }: Ground, from: Placed, to: Placed): Placed {
  let now = to
  for (const [id, set] of to) {
    if (set === 'both' && from.get(id) === 0) {
      const next = new Map(now).set(id, 0 as const)
      if (standing(tree, next, starts).loose.length <= standing(tree, now, starts).loose.length) {
        now = next
      }
    }
  }
  return now
}

/** What the first has to put to be as the second, point by point and set by set. */
export function toPut(from: Placed, to: Placed): readonly PointIn[] {
  return [...to].flatMap(([id, set]): PointIn[] => {
    const held = from.get(id)
    return covers(held, set) || (held === 'both' && set !== 0)
      ? []
      : unitsOf(new Map([[id, set]])).filter((one) => one.set !== held)
  })
}

/** And what it has to give back. One that is there with every weapon already is not moved. */
export function toGiveBack(from: Placed, to: Placed): readonly PointIn[] {
  return [...from].flatMap(([id, set]): PointIn[] => {
    const wanted = to.get(id)
    return wanted !== undefined && (covers(set, wanted) || (wanted === 'both' && set !== 0))
      ? []
      : unitsOf(new Map([[id, set]])).filter((one) => one.set !== wanted)
  })
}
