import type { Poe2CompactTree, Poe2TreeNode } from '../../../../shared/poe2/tree'
import type { Poe2TreeSpec } from '../../../../shared/poe2/build'
import { classNameId } from '../../../../shared/poe2/class-names'
import type { Trial } from './trials'
import { cellsOf, type SceneCell } from './scene-cells'

export type TreePoint = {
  node: Poe2TreeNode
  x: number
  y: number
  /** In the tree's own units, to the outer edge of the frame. */
  radius: number
  /** 1, or less in an ascendancy that had to fit the middle. */
  size: number
  marked: boolean
  /** Wanted by a plan and not placed yet; `next` are the first of them. */
  planned?: 'next' | 'later'
  /** A number of the page stands over it, and says it is one of the next. */
  numbered?: true
  /** Its place in a route that goes one point at a time. */
  order?: number
  /** When to take it, of a point of the ascendancy. */
  trial?: Trial
  /** Theirs, and to be given back: the stage they are in has no use for it. */
  leaving?: boolean
  /** Names of the game's drawings: the icon, a frame of its own, the jewel in the socket. */
  icon?: string
  frame?: string
  jewel?: string
  /** Whose jewel is in the socket, with a drawing or without one. */
  held?: 'mine' | 'guide'
  /** The attribute chosen in a point that lets the person choose. */
  attribute?: 'str' | 'dex' | 'int'
  /** The build's author wrote a tip about it. */
  noted?: boolean
  /** Counts only with one set of weapons, or was put once in each. */
  set?: 1 | 2 | 'both'
}

export type Box = { minX: number; minY: number; maxX: number; maxY: number }

/** Everything needed to draw one tree, worked out once and not at each frame. */
export type TreeScene = {
  points: readonly TreePoint[]
  byId: ReadonlyMap<number, TreePoint>
  marked: readonly TreePoint[]
  planned: readonly TreePoint[]
  /** Those of the ascendancy that say when to take them. */
  trials: readonly TreePoint[]
  /** The tree in squares, so that a frame draws only those it shows. */
  cells: readonly SceneCell[]
  lines: readonly TreeLine[]
  backdrop: TreeBackdrop
  /** The whole tree, and the part the build uses. */
  all: Box & { round?: boolean }
  used: Box
}

export type TreeBackdrop = {
  /** The class or ascendancy in the middle; without it there is no middle ring. */
  hero?: string
  /** Radians of the class's own place on the ring. */
  startsAt?: number
  /** An ascendancy's points are over the drawing, which goes darker under them. */
  covered?: boolean
  patterns?: readonly { name: string; x: number; y: number; lit: boolean }[]
  /** What each starting point shows, in the trees that are not a character's. */
  emblem?: string
}

const RADIUS: Record<Poe2TreeNode['kind'], number> = {
  small: 52,
  notable: 78,
  keystone: 116,
  jewel: 70,
  'class-start': 90,
  'ascendancy-start': 46,
  mastery: 0
}

/** The ascendancy's points sit far outside in the data; the game shows them in the empty middle. */
const MIDDLE_RADIUS = 1080

const EMPTY_BOX: Box = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity }

export function boxOf(points: readonly { x: number; y: number }[]): Box {
  return points.reduce<Box>(
    (box, { x, y }) => ({
      minX: Math.min(box.minX, x),
      minY: Math.min(box.minY, y),
      maxX: Math.max(box.maxX, x),
      maxY: Math.max(box.maxY, y)
    }),
    EMPTY_BOX
  )
}

export function markedIds(spec: Poe2TreeSpec): ReadonlySet<number> {
  return new Set([...spec.nodes, ...spec.weaponSet1Nodes, ...spec.weaponSet2Nodes])
}

function ascendancyShown(
  tree: Poe2CompactTree,
  marked: ReadonlySet<number>,
  ascendancy: string | null
): string | null {
  for (const id of marked) {
    const own = tree.nodes[String(id)]?.ascendancy
    if (own) {
      return own
    }
  }
  const wanted = classNameId(ascendancy)
  const found = wanted
    ? Object.values(tree.nodes).find((node) => classNameId(node.ascendancy) === wanted)
    : undefined
  return found?.ascendancy ?? null
}

/** Where each point is drawn: the tree without other classes' ascendancies nor the plain art. */
export function placePoints(
  tree: Poe2CompactTree,
  marked: ReadonlySet<number>,
  ascendancy: string | null
): readonly TreePoint[] {
  const shown = ascendancyShown(tree, marked, ascendancy)
  const nodes = Object.values(tree.nodes).filter(
    (node) => node.kind !== 'mastery' && (!node.ascendancy || node.ascendancy === shown)
  )
  const box = boxOf(nodes.filter((node) => node.ascendancy))
  const middle = { x: (box.minX + box.maxX) / 2, y: (box.minY + box.maxY) / 2 }
  const reach = Math.hypot(box.maxX - box.minX, box.maxY - box.minY) / 2
  const scale = Math.min(1, MIDDLE_RADIUS / Math.max(1, reach))
  return nodes.map((node) => {
    const inner = node.ascendancy !== undefined
    return {
      node,
      x: inner ? (node.x - middle.x) * scale : node.x,
      y: inner ? (node.y - middle.y) * scale : node.y,
      radius: RADIUS[node.kind] * (inner ? scale : 1),
      size: inner ? scale : 1,
      marked: marked.has(node.id)
    }
  })
}

export type TreeLine = {
  from: TreePoint
  to: TreePoint
  marked: boolean
  /** Of the circle it follows, negative on the other side; 0 is a straight line. */
  bend: number
}

type Bend = readonly [from: number, to: number, radius: number]

export function linesBetween(
  points: ReadonlyMap<number, TreePoint>,
  bends: readonly Bend[] = []
): readonly TreeLine[] {
  const bent = new Map(bends.map(([from, to, radius]) => [`${from} ${to}`, radius]))
  const lines: TreeLine[] = []
  for (const from of points.values()) {
    for (const id of from.node.edges) {
      const to = points.get(id)
      const back = to?.node.edges.includes(from.node.id)
      // Listed from both ends in the data: draw it once.
      if (!to || (back && id < from.node.id) || to.node.ascendancy !== from.node.ascendancy) {
        continue
      }
      const bend = bent.get(`${from.node.id} ${id}`) ?? -(bent.get(`${id} ${from.node.id}`) ?? 0)
      lines.push({ from, to, marked: from.marked && to.marked, bend: bend * from.size })
    }
  }
  return lines
}

export function sceneOf(
  points: readonly TreePoint[],
  bends: readonly Bend[] = [],
  backdrop: TreeBackdrop = {}
): TreeScene {
  const byId = new Map(points.map((point) => [point.node.id, point]))
  const marked = points.filter((point) => point.marked)
  const planned = points.filter((point) => point.planned && !point.marked)
  const shown = [...marked, ...planned]
  const all = boxOf(points)
  const lines = linesBetween(byId, bends)
  return {
    points,
    byId,
    marked,
    planned,
    trials: points.filter((point) => point.trial),
    cells: cellsOf(points, lines),
    lines,
    backdrop,
    all,
    used: shown.length > 1 ? boxOf(shown) : all
  }
}
