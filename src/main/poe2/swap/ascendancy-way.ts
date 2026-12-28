import { isChosenInside, isFreePoint } from '../../../shared/poe2/live/free-ascendancy-points'
import { graphIn, reached, wayTo } from '../../../shared/poe2/live/points-ahead'
import type { Poe2CompactTree, Poe2TreeNode } from '../../../shared/poe2/tree'

/** Whether it takes one of the points the trials give. */
export function costsAscension({ nodes, version }: Poe2CompactTree, id: number): boolean {
  const node = nodes[String(id)]
  return (
    node?.ascendancy !== undefined &&
    node.kind !== 'ascendancy-start' &&
    !isChosenInside(id, version) &&
    !isFreePoint(id, version)
  )
}

/** Where the build's ascendancy begins: its points say which one it is, else its name. The Abyssal
 *  Lich has the places of the Lich. */
export function startOfOwn(
  tree: Poe2CompactTree,
  taken: Iterable<number>,
  name: string
): Poe2TreeNode | null {
  const starts = Object.values(tree.nodes).filter(({ kind }) => kind === 'ascendancy-start')
  const own = [...taken].map((id) => tree.nodes[String(id)]?.ascendancy).find(Boolean) ?? name
  const isOf = ({ ascendancy = '' }: Poe2TreeNode): boolean =>
    ` ${own}`.toLowerCase().endsWith(` ${ascendancy}`.toLowerCase())
  return starts.find(isOf) ?? null
}

/** What a build has without always listing it: where it begins, and the points that come free there. */
export function beginningOfOwn(tree: Poe2CompactTree, start: Poe2TreeNode): readonly number[] {
  return [
    start.id,
    ...graphIn(tree)
      .near(start.id)
      .filter(
        (id) =>
          tree.nodes[String(id)]?.kind === 'class-start' ||
          (isFreePoint(id, tree.version) && isOwn(tree, start, id))
      )
  ]
}

const isOwn = (tree: Poe2CompactTree, { ascendancy }: Poe2TreeNode, id: number): boolean =>
  tree.nodes[String(id)]?.ascendancy === ascendancy

/** The points still to take up to this one, never out of the ascendancy nor through what is chosen
 *  inside another point. */
export function wayInside(
  tree: Poe2CompactTree,
  taken: ReadonlySet<number>,
  start: Poe2TreeNode,
  point: number
): readonly number[] | null {
  const graph = graphIn(tree)
  const near = new Set(graph.near(start.id))
  const through = new Set(
    Object.values(tree.nodes).flatMap(({ id }) =>
      isOwn(tree, start, id) &&
      (id === point ||
        (!isChosenInside(id, tree.version) && (near.has(id) || !isFreePoint(id, tree.version))))
        ? [id]
        : []
    )
  )
  const held = reached(graph, [start.id], new Set([...taken].filter((id) => through.has(id))))
  const way = wayTo(graph, held, through, (id) => id === point)
  return way && way.filter((id) => !taken.has(id))
}

/** Only one of the choices inside a point holds: the others taken there, which leave. */
export function otherChoices(
  tree: Poe2CompactTree,
  taken: ReadonlySet<number>,
  point: Poe2TreeNode
): readonly number[] {
  const graph = graphIn(tree)
  const isChoice = (id: number): boolean =>
    isChosenInside(id, tree.version) && isOwn(tree, point, id)
  return isChoice(point.id)
    ? graph
        .near(point.id)
        .filter((id) => isOwn(tree, point, id))
        .flatMap((parent) => graph.near(parent))
        .filter((id) => id !== point.id && taken.has(id) && isChoice(id))
    : []
}
