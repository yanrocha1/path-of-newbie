import {
  POINT_ATTRIBUTES,
  type Poe2BuildItem,
  type Poe2TreeSpec
} from '../../../../shared/poe2/build'
import type { Poe2CompactTree, Poe2TreeNode } from '../../../../shared/poe2/tree'
import type { Placed } from '../../../../shared/poe2/live/weapon-sets'
import { hasGameArt } from '../art/game-art/game-art'
import type { TreeArt } from '../art/game-art/tree-art'
import {
  markedIds,
  placePoints,
  sceneOf,
  type TreeBackdrop,
  type TreePoint,
  type TreeScene
} from './tree-scene'
import type { Trials } from './trials'

export type BuildSceneParts = {
  tree: Poe2CompactTree
  spec: Poe2TreeSpec
  character: { className: string; ascendancy: string | null }
  art: TreeArt | null
  /** The jewels the file ties to this tree, by socket. */
  jewels: Readonly<Record<string, Poe2BuildItem>>
  /** The tree of the stage after this one. */
  goal: Poe2TreeSpec | null
  isNoted?: (id: number) => boolean
  /** The order of the ascendancy. */
  trials?: Trials
  /** Only in a build with points of one set of weapons. */
  sets?: Placed
}

const jewelArt = (names: readonly string[]): string | undefined =>
  names.find((name) => hasGameArt({ kind: 'jewel', name }))

function backdropOf(
  points: readonly TreePoint[],
  art: TreeArt | null,
  { className, ascendancy }: BuildSceneParts['character']
): TreeBackdrop {
  const start = points.find(({ node, marked }) => marked && node.kind === 'class-start')
  const inner = points.find(({ node }) => node.ascendancy)?.node.ascendancy
  const hero = [inner, ascendancy, className].find(
    (name) => name && hasGameArt({ kind: 'background', name })
  )
  const byId = new Map(points.map((point) => [point.node.id, point]))
  return {
    ...(hero ? { hero } : {}),
    ...(start ? { startsAt: Math.atan2(start.y, start.x) } : {}),
    covered: inner !== undefined,
    patterns: (art?.patterns ?? []).map(([name, x, y, litBy]) => ({
      name,
      x,
      y,
      lit: litBy.some((id) => byId.get(id)?.marked)
    }))
  }
}

export const chosenIn = (
  specs: readonly Pick<Poe2TreeSpec, 'attributeOverrides'>[]
): ReadonlyMap<number, TreePoint['attribute']> =>
  new Map(
    specs.flatMap(({ attributeOverrides }) =>
      POINT_ATTRIBUTES.flatMap((name) => attributeOverrides[name].map((id) => [id, name] as const))
    )
  )

/** One stage of a build, with the points the next stage asks for. */
export function buildScene(parts: BuildSceneParts): TreeScene {
  const { spec, goal, ...rest } = parts
  const marked = markedIds(spec)
  const wanted = goal ? markedIds(goal) : new Set<number>()
  return drawnScene({
    ...rest,
    marked,
    wanted,
    chosen: chosenIn(goal ? [goal, spec] : [spec]),
    // The first are those that touch what the person already has.
    isNext: ({ id, edges }, beside) => beside.has(id) || edges.some((other) => marked.has(other))
  })
}

/** The tree with the game's drawings, whoever says which points are had and which are wanted. */
export function drawnScene(
  parts: Pick<BuildSceneParts, 'tree' | 'character' | 'art'> & {
    jewels?: BuildSceneParts['jewels']
    /** The person's own, by socket: the names their drawing goes by. */
    own?: ReadonlyMap<number, readonly string[]>
    isNoted?: BuildSceneParts['isNoted']
    trials?: Trials
    sets?: Placed
    marked: ReadonlySet<number>
    wanted: ReadonlySet<number>
    chosen: ReadonlyMap<number, TreePoint['attribute']>
    /** Of the marked, those to give back. */
    leaving?: ReadonlySet<number>
    /** Those the page puts a number over. */
    numbered?: ReadonlySet<number>
    /** `beside`: every point that touches one of the marked. */
    isNext: (node: Poe2TreeNode, beside: ReadonlySet<number>) => boolean
  }
): TreeScene {
  const { tree, character, art, jewels = {}, marked, wanted, chosen, isNext, isNoted } = parts
  const { leaving, trials, sets, numbered, own } = parts
  const locked = new Set(
    (art?.locks ?? []).flatMap(([by, ids]) => (by.every((id) => marked.has(id)) ? [] : ids))
  )
  // As in the game, a point out of the person's reach is not on their tree: those another
  // ascendancy opens, and those that only an item can give and so have no line to them.
  const placed = placePoints(tree, marked, character.ascendancy).filter(
    ({ node: { id, edges } }) =>
      marked.has(id) || wanted.has(id) || (edges.length > 0 && !locked.has(id))
  )
  const beside = new Set(placed.flatMap((point) => (point.marked ? point.node.edges : [])))
  const points = placed.map((point): TreePoint => {
    const { id } = point.node
    const [icon, frame] = art?.nodes[String(id)] ?? []
    const jewel = jewels[String(id)]
    const mine = point.marked ? own?.get(id) : undefined
    const drawn = mine ?? (jewel && [jewel.name, jewel.base])
    const isWanted = !point.marked && wanted.has(id)
    const set = point.marked || isWanted ? sets?.get(id) : undefined
    return {
      ...point,
      icon,
      frame,
      jewel: drawn && jewelArt(drawn),
      ...(drawn ? { held: mine ? 'mine' : 'guide' } : {}),
      ...(point.marked || isWanted ? { attribute: chosen.get(id) } : {}),
      ...((point.marked || isWanted) && isNoted?.(id) ? { noted: true } : {}),
      ...((point.marked || isWanted) && trials?.has(id) ? { trial: trials.get(id) } : {}),
      ...(point.marked && leaving?.has(id) ? { leaving: true } : {}),
      ...(set ? { set } : {}),
      ...(isWanted && numbered?.has(id) ? { numbered: true } : {}),
      ...(isWanted ? { planned: isNext(point.node, beside) ? 'next' : 'later' } : {})
    }
  })
  const scene = sceneOf(points, art?.bends, backdropOf(points, art, character))
  // The Atlas maps are not round: this is only the character's tree.
  return { ...scene, all: { ...scene.all, round: true } }
}
