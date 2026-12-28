import { plainName } from '../../../shared/poe2/build-tools'
import { treeIn, type Poe2Build } from '../../../shared/poe2/build'
import { MOST_ASCENDANCY_POINTS } from '../../../shared/poe2/live/ascendancy-order'
import { mostEverAt } from '../../../shared/poe2/live/level-points'
import { leavingIn } from '../../../shared/poe2/live/set-order'
import {
  beginningOf,
  countSets,
  hasSets,
  placedIn,
  type Placed,
  type SetId
} from '../../../shared/poe2/live/weapon-sets'
import type { SwapAttribute } from '../../../shared/poe2/swap'
import type { Poe2CompactTree, Poe2TreeNode } from '../../../shared/poe2/tree'
import { costsAscension } from '../swap/ascendancy-way'
import type { SwapEdit } from '../swap/swap-xml'
import { costsPoint, isAttributePoint, leavingWith, pointsNamed, wayTo } from '../swap/tree-way'
import { orClosest } from './engine-names'
import type { BuildChange } from './read-changes'
import { ToolRefused } from './tool-refused'

/** A build begun here may be far from the point. */
const LONGEST_WAY = 40

const nodeOf = (tree: Poe2CompactTree, id: number): Poe2TreeNode | undefined =>
  tree.nodes[String(id)]
const isForAll = (set: SetId | 'both' | undefined): boolean =>
  set === undefined || set === 0 || set === 'both'
const same = (one: string | undefined, other: string): boolean =>
  one?.toLowerCase() === other.toLowerCase()

export function startOfAscendancy(tree: Poe2CompactTree, name: string): number | null {
  return (
    Object.values(tree.nodes).find(
      ({ kind, ascendancy }) => kind === 'ascendancy-start' && same(ascendancy, name)
    )?.id ?? null
  )
}

/** Those reached from the start of the ascendancy, each with the one before it. */
function fromStart(
  tree: Poe2CompactTree,
  start: number,
  mayPass: (node: Poe2TreeNode) => boolean
): ReadonlyMap<number, number | null> {
  const cameFrom = new Map<number, number | null>([[start, null]])
  const queue = [start]
  for (let id = queue.shift(); id !== undefined; id = queue.shift()) {
    for (const next of nodeOf(tree, id)?.edges ?? []) {
      const node = nodeOf(tree, next)
      if (node && !cameFrom.has(next) && mayPass(node)) {
        cameFrom.set(next, id)
        queue.push(next)
      }
    }
  }
  return cameFrom
}

function wayInAscendancy(
  tree: Poe2CompactTree,
  taken: ReadonlySet<number>,
  name: string,
  point: number
): readonly number[] | null {
  const start = startOfAscendancy(tree, name)
  if (start === null) {
    return null
  }
  const cameFrom = fromStart(tree, start, ({ ascendancy }) => same(ascendancy, name))
  const way: number[] = []
  for (let at: number | null = point; at !== null; at = cameFrom.get(at) ?? null) {
    if (!cameFrom.has(at)) {
      return null
    }
    if (!taken.has(at)) {
      way.unshift(at)
    }
  }
  return way
}

/** The point and what only it holds. */
function leaving(
  tree: Poe2CompactTree,
  taken: ReadonlySet<number>,
  { id, ascendancy }: Poe2TreeNode,
  /** In a build with points of one set of weapons. */
  placed: Placed | null
): readonly number[] {
  if (!ascendancy) {
    return placed
      ? leavingIn({ tree, starts: beginningOf(tree, placed) }, placed, id)
      : leavingWith(tree, taken, id)
  }
  const start = startOfAscendancy(tree, ascendancy)
  if (start === null) {
    return [id]
  }
  const mine = (node: Poe2TreeNode): boolean =>
    node.id !== id && taken.has(node.id) && same(node.ascendancy, ascendancy)
  const kept = fromStart(tree, start, mine)
  return [...taken].filter(
    (one) => same(nodeOf(tree, one)?.ascendancy, ascendancy) && !kept.has(one)
  )
}

const bigNames = (tree: Poe2CompactTree): readonly string[] =>
  Object.values(tree.nodes).flatMap(({ kind, name }) =>
    kind === 'notable' || kind === 'keystone' ? [name] : []
  )

const ATTRIBUTE_WORDS: Readonly<Record<SwapAttribute, string>> = {
  str: 'Strength',
  dex: 'Dexterity',
  int: 'Intelligence'
}

/** What most of its attribute points already give, or what its skills ask for most. */
function usualAttribute(build: Poe2Build): SwapAttribute {
  const {
    str = [],
    dex = [],
    int = []
  } = treeIn(build, build.sets.activeTreeIndex)?.attributeOverrides ?? {}
  const [most] = (
    [
      ['int', int.length],
      ['str', str.length],
      ['dex', dex.length]
    ] as const
  ).toSorted((a, b) => b[1] - a[1])
  if (most && most[1] > 0) {
    return most[0]
  }
  const first = /^(?:witch|sorceress)/i.test(build.character.className)
    ? 'int'
    : /^(?:ranger|huntress|monk|shadow|mercenary)/i.test(build.character.className)
      ? 'dex'
      : 'str'
  return first
}

/** The points a change takes and gives back, as an edit of the build's text. */
export function pointEdit(
  build: Poe2Build,
  tree: Poe2CompactTree | null,
  { add, remove, attribute }: BuildChange & { kind: 'point' }
): { readonly edit: SwapEdit & { kind: 'point' }; readonly notes: readonly string[] } {
  const spec = treeIn(build, build.sets.activeTreeIndex)
  if (!tree || !spec) {
    throw new ToolRefused('This build has no passive tree the app can read.')
  }
  const taken = new Set(spec.nodes)
  const placed = hasSets(spec) ? placedIn(tree, spec) : null
  const notes: string[] = []
  let gone: readonly number[] = []
  if (remove) {
    const named = pointsNamed(tree, remove)
    const point = named.find(({ id }) => taken.has(id))
    if (!point) {
      throw new ToolRefused(
        named.length > 0
          ? `This build does not have the passive "${remove}".`
          : `There is no notable or keystone "${remove}".${orClosest(remove, bigNames(tree))}`
      )
    }
    gone = leaving(tree, taken, point, placed)
    gone.forEach((id) => taken.delete(id))
    if (gone.length > 1) {
      notes.push(
        `Giving back ${point.name} also gave back ${gone.length - 1} points beyond it.`,
        `In the game those come out first, the farthest before: ${gone
          .filter((id) => id !== point.id)
          .map((id) => `${nodeOf(tree, id)?.name ?? 'unknown'} (point ${id})`)
          .join('; ')}; and ${point.name} last.`
      )
    }
  }
  let way: readonly number[] = []
  if (add) {
    const named = pointsNamed(tree, add)
    if (named.length === 0) {
      throw new ToolRefused(
        `There is no notable or keystone "${add}".${orClosest(add, bigNames(tree))}`
      )
    }
    if (named.some(({ id }) => taken.has(id))) {
      throw new ToolRefused(`This build already has the passive "${add}".`)
    }
    const { ascendancy } = build.character
    const mine = named.filter((node) => !node.ascendancy || same(node.ascendancy, ascendancy))
    if (mine.length === 0) {
      throw new ToolRefused(
        `"${add}" is of the ascendancy ${named[0]!.ascendancy}, and this build is ${ascendancy === 'None' ? 'without an ascendancy' : plainName(ascendancy)}.`
      )
    }
    // A point of any weapon never hangs from one of a single set.
    const held = new Set([...taken].filter((id) => !placed || isForAll(placed.get(id))))
    const [shortest] = mine
      .flatMap((node) => {
        const found = node.ascendancy
          ? wayInAscendancy(tree, taken, node.ascendancy, node.id)
          : wayTo(tree, held, node.id, LONGEST_WAY)
        return found ? [found] : []
      })
      .toSorted((a, b) => a.length - b.length)
    if (!shortest) {
      throw new ToolRefused(`"${add}" is too far from the points of this build.`)
    }
    way = shortest
    const moved = way.filter((id) => taken.has(id))
    if (moved.length > 0) {
      gone = [...gone, ...moved]
      notes.push(
        `${moved.length} ${moved.length === 1 ? 'point' : 'points'} on the way were of one weapon set and are now common: in the game they are given back and taken again with no set chosen.`
      )
    }
    notes.push(
      `Taking ${named[0]!.name} uses ${way.length} ${way.length === 1 ? 'point' : 'points'}, the way included.`
    )
  }
  const attributeNodes = way.filter((id) => {
    const node = nodeOf(tree, id)
    return node !== undefined && isAttributePoint(node)
  })
  const gives = attribute ?? usualAttribute(build)
  if (attributeNodes.length > 0) {
    notes.push(
      `${attributeNodes.length} attribute ${attributeNodes.length === 1 ? 'point' : 'points'} on the way set to ${ATTRIBUTE_WORDS[gives]}${attribute ? '' : ' (say "attribute" for another)'}.`
    )
  }
  return {
    edit: { kind: 'point', add: way, remove: gone, attributeNodes, attribute: gives },
    notes
  }
}

/** Says when nobody of that level can have so many points. */
export function pointsNote(build: Poe2Build, tree: Poe2CompactTree | null): string | null {
  const spec = treeIn(build, build.sets.activeTreeIndex)
  if (!tree || !spec) {
    return null
  }
  const spent = [...new Set(spec.nodes)].flatMap((id) => {
    const node = nodeOf(tree, id)
    return node && costsPoint(node) ? [node] : []
  })
  const main = hasSets(spec)
    ? countSets(placedIn(tree, spec)).points
    : spent.filter(({ ascendancy }) => !ascendancy).length
  const ascended = spent.filter(({ id }) => costsAscension(tree, id)).length
  const { level } = build.character
  return main > mostEverAt(level)
    ? `It uses ${main} passive points, and level ${level} has at most ${mostEverAt(level)}: raise the level or give points back.`
    : ascended > MOST_ASCENDANCY_POINTS
      ? `It uses ${ascended} ascendancy points, and there are ${MOST_ASCENDANCY_POINTS}.`
      : null
}
