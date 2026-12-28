import { MOST_ASCENDANCY_POINTS } from '../../../shared/poe2/live/ascendancy-order'
import {
  asksChoice,
  isChosenInside,
  isFreePoint
} from '../../../shared/poe2/live/free-ascendancy-points'
import type { SwapPiece, SwapRequest, SwapSuggestion } from '../../../shared/poe2/swap'
import {
  ABYSSAL_LICH,
  differsByLich,
  treeFor,
  type Poe2CompactTree,
  type Poe2TreeNode
} from '../../../shared/poe2/tree'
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
import { knowsWhichLich } from './which-lich'

/** What is chosen inside a point of the ascendancy has a name of its own too. */
const pointsCalled = (tree: Poe2CompactTree, name: string): readonly Poe2TreeNode[] => [
  ...pointsNamed(tree, name),
  ...Object.values(tree.nodes).filter(
    (node) => isChosenInside(node.id, tree.version) && same(node.name, name)
  )
]

export function planPoint(
  { xml, build, tree: whole }: SwapSources,
  swap: SwapSuggestion & { kind: 'point' },
  attribute: SwapRequest['attribute']
): SwapPlan | Refused {
  const spec = build.sets.trees[build.sets.activeTreeIndex - 1]
  if (!whole || !spec) {
    return refused('build-not-supported')
  }
  const tree = treeFor(whole, build.character.ascendancy)
  const isSure = knowsWhichLich(xml, build, tree)
  /** What the build does not have by that name: it may be of the other Lich. */
  const notHere = (name: string): Refused => {
    const [of] = [whole, treeFor(whole, ABYSSAL_LICH)].flatMap((other) => pointsCalled(other, name))
    return !of
      ? refused('unknown-point')
      : !isSure && differsByLich(of.id) && start && nodeIn(of.id)?.ascendancy === start.ascendancy
        ? refused('ascendancy-unsure')
        : refused('other-ascendancy', of.name)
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
  const asked = new Set<number>()
  for (const name of swap.remove ?? []) {
    const named = pointsCalled(tree, name)
    const point = named.find(({ id }) => taken.has(id) || left.has(id))
    if (!point) {
      return named[0] ? refused('point-not-taken', named[0].name, named[0].id) : notHere(name)
    }
    if (isFreePoint(point.id, tree.version)) {
      return refused('free-point', point.name, point.id)
    }
    if (!isSure && differsByLich(point.id)) {
      return refused('ascendancy-unsure')
    }
    asked.add(point.id)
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
      return notHere(swap.add)
    }
    if (another) {
      return refused('which-point', point.name)
    }
    if (!isSure && differsByLich(point.id)) {
      return refused('ascendancy-unsure')
    }
    if (taken.has(point.id)) {
      return refused('point-taken', point.name, point.id)
    }
    if (isFreePoint(point.id, tree.version)) {
      return refused('free-point', point.name, point.id)
    }
    otherChoices(tree, taken, point).forEach(giveBack)
    const wayWithout = (avoid: ReadonlySet<number>): readonly number[] | null =>
      point.ascendancy && start
        ? wayInside(tree, taken, start, point.id, avoid)
        : wayTo(tree, taken, point.id, undefined, avoid)
    const found = wayWithout(asked)
    if (!found) {
      return refused(
        asked.size > 0 && wayWithout(new Set()) ? 'needs-what-leaves' : 'unreachable-point',
        point.name,
        point.id
      )
    }
    way = found
    if (ascensions([...taken, ...way]) > Math.max(before, MOST_ASCENDANCY_POINTS)) {
      return refused('ascendancy-full', point.name, point.id)
    }
    steps.push(
      ...way.map((nodeId) => ({ op: 'node', params: { nodeId, action: 'alloc' } }) as const)
    )
  }
  const target = way.at(-1) ?? null
  // What left with a point and comes back by another way never moved.
  const back = new Set(way.filter((id) => left.delete(id)))
  back.forEach((id) => taken.add(id))
  way = way.filter((id) => !back.has(id))
  if (!isSure && [...way, ...left].some(differsByLich)) {
    return refused('ascendancy-unsure')
  }
  const isOfAscendancy = [...way, ...left].some(isInner)
  const isNamed = ({ id, kind }: Poe2TreeNode): boolean =>
    kind === 'notable' || kind === 'keystone' || isChosenInside(id, tree.version)
  const hasChoice = (point: number): boolean =>
    way.some((id) => isChosenInside(id, tree.version) && nodeIn(id)?.edges.includes(point))
  const attributeNodes = way.filter((id) => {
    const node = nodeIn(id)
    return node !== undefined && isAttributePoint(node)
  })
  const pieces = (ids: readonly number[]): SwapPiece[] =>
    ids.flatMap((id) => {
      const node = nodeIn(id)
      return node
        ? [
            {
              name: node.name,
              ...(node.ascendancy && isNamed(node)
                ? { lines: node.stats.flatMap((stat) => stat.split('\n')) }
                : {})
            }
          ]
        : []
    })
  return {
    steps,
    points: { add: way, remove: [...left] },
    fromText: isOfAscendancy || back.size > 0,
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
        node: target,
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
