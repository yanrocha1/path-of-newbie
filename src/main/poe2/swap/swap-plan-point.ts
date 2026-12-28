import { MOST_ASCENDANCY_POINTS } from '../../../shared/poe2/live/ascendancy-order'
import {
  asksChoice,
  isChosenInside,
  isFreePoint
} from '../../../shared/poe2/live/free-ascendancy-points'
import type { SwapPiece, SwapRequest, SwapSuggestion } from '../../../shared/poe2/swap'
import type { Poe2CompactTree, Poe2TreeNode } from '../../../shared/poe2/tree'
import {
  beginningOfOwn,
  costsAscension,
  otherChoices,
  startOfOwn,
  wayInside
} from './ascendancy-way'
import type { SwapStep } from './swap-engine'
import { refused, same, type Refused, type SwapPlan, type SwapSources } from './swap-plan-parts'
import { isAttributePoint, leavingWith, pointsNamed, wayTo } from './tree-way'

/** What is chosen inside a point of the ascendancy has a name of its own too. */
const pointsCalled = (tree: Poe2CompactTree, name: string): readonly Poe2TreeNode[] => [
  ...pointsNamed(tree, name),
  ...Object.values(tree.nodes).filter(
    (node) => isChosenInside(node.id, tree.version) && same(node.name, name)
  )
]

export function planPoint(
  { build, tree }: SwapSources,
  swap: SwapSuggestion & { kind: 'point' },
  attribute: SwapRequest['attribute']
): SwapPlan | Refused {
  const spec = build.sets.trees[build.sets.activeTreeIndex - 1]
  if (!tree || !spec) {
    return refused('build-not-supported')
  }
  const taken = new Set(spec.nodes)
  const start = startOfOwn(tree, taken, build.character.ascendancy)
  const beginning = start ? beginningOfOwn(tree, start) : []
  const nodeIn = (id: number) => tree.nodes[String(id)]
  const isInner = (id: number): boolean => nodeIn(id)?.ascendancy !== undefined
  const ascensions = (ids: Iterable<number>): number =>
    [...ids].filter((id) => costsAscension(tree, id)).length
  const before = ascensions(taken)
  const left = new Set<number>()
  const steps: SwapStep[] = []
  const giveBack = (point: number): void => {
    for (const id of leavingWith(tree, new Set([...taken, ...beginning]), point)) {
      if (taken.delete(id)) {
        left.add(id)
      }
    }
    steps.push({ op: 'node', params: { nodeId: point, action: 'dealloc' } })
  }
  for (const name of swap.remove ?? []) {
    const named = pointsCalled(tree, name)
    const point = named.find(({ id }) => taken.has(id) || left.has(id))
    if (!point) {
      return named.length === 0 ? refused('unknown-point') : refused('point-not-taken', name)
    }
    if (isFreePoint(point.id, tree.version)) {
      return refused('free-point', point.name, point.id)
    }
    if (!left.has(point.id)) {
      giveBack(point.id)
    }
  }
  let way: readonly number[] = []
  if (swap.add) {
    const named = pointsCalled(tree, swap.add)
    const [point, another] = named.filter(
      ({ ascendancy }) => !ascendancy || ascendancy === start?.ascendancy
    )
    if (!point) {
      return named.length === 0 ? refused('unknown-point') : refused('other-ascendancy', swap.add)
    }
    if (another) {
      return refused('which-point', swap.add)
    }
    if (taken.has(point.id)) {
      return refused('point-taken', point.name, point.id)
    }
    if (isFreePoint(point.id, tree.version)) {
      return refused('free-point', point.name, point.id)
    }
    otherChoices(tree, taken, point).forEach(giveBack)
    const found =
      point.ascendancy && start
        ? wayInside(tree, taken, start, point.id)
        : wayTo(tree, taken, point.id)
    if (!found) {
      return refused('unreachable-point', point.name, point.id)
    }
    way = found
    if (ascensions([...taken, ...way]) > Math.max(before, MOST_ASCENDANCY_POINTS)) {
      return refused('ascendancy-full', point.name, point.id)
    }
    steps.push(
      ...way.map((nodeId) => ({ op: 'node', params: { nodeId, action: 'alloc' } }) as const)
    )
  }
  const isOfAscendancy = [...way, ...left].some(isInner)
  const hasChoice = (point: number): boolean =>
    way.some((id) => isChosenInside(id, tree.version) && nodeIn(id)?.edges.includes(point))
  const attributeNodes = way.filter((id) => {
    const node = nodeIn(id)
    return node !== undefined && isAttributePoint(node)
  })
  const pieces = (ids: readonly number[]): SwapPiece[] =>
    ids.flatMap((id) => {
      const node = nodeIn(id)
      return node ? [{ name: node.name }] : []
    })
  return {
    steps,
    points: { add: way, remove: [...left] },
    fromText: isOfAscendancy,
    edit: () => ({
      kind: 'point',
      add: way,
      remove: [...left],
      attributeNodes,
      attribute: attribute ?? 'str'
    }),
    card: {
      kind: 'point',
      slot: null,
      skill: null,
      out: pieces([...left]),
      in: pieces(way),
      level: null,
      points: {
        spent: way.filter((id) => !isInner(id)).length,
        back: [...left].filter((id) => !isInner(id)).length,
        attributes: attributeNodes.length,
        attribute: attributeNodes.length > 0 ? attribute : null,
        node: way.at(-1) ?? null,
        ...(isOfAscendancy
          ? {
              ascendancy: {
                spent: ascensions(way),
                back: ascensions(left),
                total: ascensions([...taken, ...way]),
                most: MOST_ASCENDANCY_POINTS,
                choose: way
                  .filter((id) => asksChoice(id, tree.version) && !hasChoice(id))
                  .flatMap((id) => nodeIn(id)?.name ?? [])
              }
            }
          : {})
      }
    },
    counts: null
  }
}
