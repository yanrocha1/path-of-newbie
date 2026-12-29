import type { Poe2CompactTree, Poe2TreeNode } from '../../../shared/poe2/tree'

const LONGEST_WAY = 15

/** Whether somebody spends a point on it. The rewards of the campaign are in the tree too, with no way
 *  to them, and nobody buys those. */
export const costsPoint = ({ kind, ascendancy, edges }: Poe2TreeNode): boolean =>
  !kind.endsWith('-start') && (ascendancy !== undefined || edges.length > 0)

export const isAttributePoint = (node: Poe2TreeNode): boolean =>
  node.kind === 'small' && node.name === 'Attribute'

const isMain = (node: Poe2TreeNode | undefined): node is Poe2TreeNode =>
  node !== undefined && node.ascendancy === undefined && node.kind !== 'mastery'

const nodeOf = (tree: Poe2CompactTree, id: number): Poe2TreeNode | undefined =>
  tree.nodes[String(id)]

/** The class's start, which some files list among the points and others leave out. */
function startsOf(tree: Poe2CompactTree, taken: ReadonlySet<number>): readonly number[] {
  const starts = Object.values(tree.nodes).filter(({ kind }) => kind === 'class-start')
  const listed = starts.filter(({ id }) => taken.has(id))
  return (
    listed.length > 0 ? listed : starts.filter(({ edges }) => edges.some((id) => taken.has(id)))
  ).map(({ id }) => id)
}

function reached(
  tree: Poe2CompactTree,
  taken: ReadonlySet<number>,
  from: readonly number[]
): Set<number> {
  const seen = new Set(from)
  const queue = [...from]
  for (let id = queue.pop(); id !== undefined; id = queue.pop()) {
    for (const next of nodeOf(tree, id)?.edges ?? []) {
      if (taken.has(next) && !seen.has(next)) {
        seen.add(next)
        queue.push(next)
      }
    }
  }
  return seen
}

/** The point and everything that hangs only from it, as the engine takes them out. */
export function leavingWith(
  tree: Poe2CompactTree,
  taken: ReadonlySet<number>,
  point: number
): readonly number[] {
  const starts = startsOf(tree, taken)
  const rest = new Set(taken)
  rest.delete(point)
  const before = reached(tree, taken, starts)
  const after = reached(tree, rest, starts)
  return [...taken].filter((id) => id === point || (before.has(id) && !after.has(id)))
}

/** The shortest way from today's points, one point at a time and ending at `point`. Never through a
 *  keystone, which changes how the character plays. */
export function wayTo(
  tree: Poe2CompactTree,
  taken: ReadonlySet<number>,
  point: number,
  longest = LONGEST_WAY,
  avoid: ReadonlySet<number> = new Set()
): readonly number[] | null {
  const from = [...reached(tree, taken, startsOf(tree, taken))].toSorted((a, b) => a - b)
  const cameFrom = new Map<number, number | null>(from.map((id) => [id, null]))
  let edge = from
  for (let steps = 0; steps < longest && edge.length > 0; steps += 1) {
    const next: number[] = []
    for (const id of edge) {
      for (const neighbour of (nodeOf(tree, id)?.edges ?? []).toSorted((a, b) => a - b)) {
        const node = nodeOf(tree, neighbour)
        if (
          avoid.has(neighbour) ||
          cameFrom.has(neighbour) ||
          !isMain(node) ||
          node.kind === 'class-start'
        ) {
          continue
        }
        cameFrom.set(neighbour, id)
        if (neighbour === point) {
          const way: number[] = []
          for (
            let at: number | null = point;
            at !== null && !taken.has(at);
            at = cameFrom.get(at) ?? null
          ) {
            way.unshift(at)
          }
          return way.filter((one) => nodeOf(tree, one)?.kind !== 'class-start')
        }
        if (node.kind !== 'keystone') {
          next.push(neighbour)
        }
      }
    }
    edge = next
  }
  return null
}

/** The points the AI may name: the main tree's big ones, by their name. */
export function pointsNamed(tree: Poe2CompactTree, name: string): readonly Poe2TreeNode[] {
  const wanted = name.toLowerCase()
  return Object.values(tree.nodes).filter(
    (node) =>
      (node.kind === 'notable' || node.kind === 'keystone') && node.name.toLowerCase() === wanted
  )
}
