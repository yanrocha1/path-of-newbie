import { treeIn, type Poe2Build, type Poe2TreeSpec } from '../../../shared/poe2/build'
import { REWARD_NODES } from '../../../shared/poe2/leveling'
import { changeTree } from '../../../shared/poe2/live/set-change'
import { costBetween } from '../../../shared/poe2/live/set-path'
import {
  beginningOf,
  hasSets,
  placedAs,
  placedIn,
  standing,
  type Placed,
  type PointIn
} from '../../../shared/poe2/live/weapon-sets'
import type { Poe2CompactTree } from '../../../shared/poe2/tree'
import { costsPoint } from '../swap/tree-way'
import type { PersonNow } from './choose-build'

/** More of them would fill the conversation: the person sees the rest in the tree. */
const MOST_NAMED = 60

const counted = (tree: Poe2CompactTree | null, ids: Iterable<number>): ReadonlySet<number> =>
  new Set(
    [...ids].filter((id) => {
      const node = tree?.nodes[String(id)]
      return node ? costsPoint(node) : !REWARD_NODES.has(id)
    })
  )

const specOf = (build: Poe2Build): Poe2TreeSpec | null =>
  treeIn(build, build.sets.activeTreeIndex) ?? null
const pointsOf = (build: Poe2Build): readonly number[] => specOf(build)?.nodes ?? []

const said = (whose: string, back: number, more: number): string =>
  `Against ${whose}, this tree gives back ${back} passive points and takes ${more} others.`

const differ = (before: ReadonlySet<number>, after: ReadonlySet<number>): [number, number] => [
  [...before].filter((id) => !after.has(id)).length,
  [...after].filter((id) => !before.has(id)).length
]

const nameIn =
  (tree: Poe2CompactTree) =>
  ({ id, set }: PointIn): string => {
    const name = tree.nodes[String(id)]?.name ?? 'unknown'
    return `${name} (point ${id}${set === 0 ? '' : `, weapon set ${set}`})`
  }

/** The points to give back, one at a time: none is ever a bridge something still hangs from. */
function orderSaid(tree: Poe2CompactTree, from: Placed, to: Placed): readonly string[] {
  const ground = { tree, starts: beginningOf(tree, to, from) }
  if (standing(tree, from, ground.starts).loose.length > 0) {
    // The app only supposes where their points are, and here it is wrong of some.
    return [
      'The order to give them back is not known: give none, and make none up. A point others hang from cannot be given back in the game.'
    ]
  }
  const { turns, again } = changeTree(ground, from, to)
  const name = nameIn(tree)
  const all = turns.flatMap(({ back, bridge }) => [
    ...back.map((one) => `give back ${name(one)}`),
    ...bridge.flatMap(({ put }) => put.map((one) => `take ${name(one)}`))
  ])
  if (all.length === 0) {
    return []
  }
  return [
    `Safe order, one at a time and never another one, so that no point is left loose: ${all.slice(0, MOST_NAMED).join('; ')}.`,
    ...(all.length > MOST_NAMED
      ? [`${all.length - MOST_NAMED} more follow: tell the player that the list goes on.`]
      : []),
    ...(again.length > 0
      ? [`These have to come out for a while and are taken again: ${again.map(name).join('; ')}.`]
      : [])
  ]
}

/** What the new tree costs: points given back cost gold, which the engine does not count. */
export function pointsBack(
  from: Poe2Build,
  to: Poe2Build,
  person: PersonNow,
  tree: Poe2CompactTree | null
): readonly string[] {
  const after = counted(tree, pointsOf(to))
  const before = counted(tree, pointsOf(from))
  const [was, is] = [specOf(from), specOf(to)]
  const isSameSets =
    JSON.stringify([was?.weaponSet1Nodes, was?.weaponSet2Nodes]) ===
    JSON.stringify([is?.weaponSet1Nodes, is?.weaponSet2Nodes])
  if (isSameSets && before.size === after.size && [...before].every((id) => after.has(id))) {
    return []
  }
  const taken = typeof person === 'string' ? null : person.own.taken
  const placed =
    tree && was && is
      ? {
          from: placedIn(tree, was),
          to: placedIn(tree, is),
          // Where they are is where the tree they come from wants them: one that changes sets still has to
          // come out first.
          own: taken && placedAs(tree, taken, [placedIn(tree, was), placedIn(tree, is)])
        }
      : null
  const between = (one: Placed, ids: ReadonlySet<number>): [number, number] => {
    if (!tree || !placed || !(hasSets(was) || hasSets(is))) {
      return differ(ids, after)
    }
    const ground = { tree, starts: beginningOf(tree, placed.to, one) }
    const { back, take } = costBetween({ ground }, one, placed.to)
    // One in each set of weapons is a single point; the ascendancy's are paid apart.
    const inner = (all: ReadonlySet<number>): ReadonlySet<number> =>
      new Set([...all].filter((id) => tree.nodes[String(id)]?.ascendancy))
    const [backIn, moreIn] = differ(inner(ids), inner(after))
    return [back + backIn, take + moreIn]
  }
  return [
    said('the build it began from', ...between(placed?.from ?? new Map(), before)),
    ...(taken
      ? [
          said(
            'the points the player has today',
            ...between(placed?.own ?? new Map(), counted(tree, taken))
          )
        ]
      : []),
    'Giving points back costs gold in the game; how much is not informed.',
    ...(tree && placed ? orderSaid(tree, placed.own ?? placed.from, placed.to) : [])
  ]
}
