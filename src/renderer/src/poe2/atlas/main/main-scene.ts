import type { AtlasPointKind, AtlasTree } from '../../../../../shared/poe2/atlas'
import { boxOf, linesBetween, placePoints } from '../../tree/tree-scene'
import type { Box, TreeLine, TreePoint } from '../../tree/tree-scene'
import { lookFrom, sizeOf, type Camera, type Part, type Size } from '../../tree/tree-camera'

/** The points stand this much farther apart than in the data, so that the circles are small beside
 *  the space between them, as in the game. */
export const SPREAD = 2.5
const RADIUS: Record<AtlasPointKind, number> = {
  start: 130,
  free: 50,
  small: 60,
  notable: 88,
  choice: 100
}
const LEAST: Record<AtlasPointKind, number> = {
  start: 20,
  free: 7,
  small: 8,
  notable: 13,
  choice: 15
}
/** The points that say their number, with the next one: as many as the column lists. */
export const SOON = 4
const NEXT_GROWS = 1.75
/** Closer than this the drawings can be told apart; farther, a point is a dot of its colour. */
export const READ_FROM = 0.1
const LEAST_FAR = 0.36

export type MainPoint = TreePoint & {
  readonly point: AtlasPointKind
  readonly title: string
  /** The place in the game's list of the option chosen in it, from 1. */
  readonly choice?: number
  /** Where its number has room, in radians. */
  readonly aside: number
}

export type MainScene = {
  readonly points: readonly MainPoint[]
  readonly byId: ReadonlyMap<number, MainPoint>
  readonly lines: readonly TreeLine[]
  readonly all: Box
  readonly emblem?: string
}

const TURN = Math.PI * 2
const PLACES = 16
const ENOUGH = Math.PI / 6

/** Its right side where the number fits between the lines, or else the direction farthest from them. */
function asideOf(point: TreePoint, byId: ReadonlyMap<number, TreePoint>): number {
  const taken = [...byId.values()]
    .filter(({ node }) => node.edges.includes(point.node.id) || point.node.edges.includes(node.id))
    .map((other) => Math.atan2(other.y - point.y, other.x - point.x))
  const from = 0
  let best = { angle: from, room: -1 }
  for (let turn = 0; turn < PLACES; turn += 1) {
    const angle = from + ((turn % 2 ? -1 : 1) * Math.ceil(turn / 2) * TURN) / PLACES
    const room = Math.min(
      ENOUGH,
      ...taken.map((one) => Math.abs(Math.atan2(Math.sin(one - angle), Math.cos(one - angle))))
    )
    if (room > best.room + 0.01) {
      best = { angle, room }
    }
  }
  return best.angle
}

/** 2 is the person's way, and 1 the step to the next point. */
export const wayOf = ({ marked, from, to }: TreeLine): 0 | 1 | 2 =>
  marked
    ? 2
    : (from.marked && to.planned === 'next') || (to.marked && from.planned === 'next')
      ? 1
      : 0

export function mainScene(props: {
  tree: AtlasTree
  placed: readonly number[]
  options: Readonly<Record<string, string>>
  left: readonly number[]
  next: number | undefined
  /** How many of them say their number. */
  soon: number
  numbers: ReadonlyMap<number, number>
  titleOf: (id: number) => string
}): MainScene {
  const { tree, placed, options, left, next, numbers, titleOf } = props
  const waiting = new Set(left)
  const soon = new Set(left.filter((id) => numbers.has(id)).slice(0, props.soon))
  const drawn = placePoints(tree, new Set([...tree.starts, ...placed]), null).map(
    (point): TreePoint => {
      const { id } = point.node
      const icon = tree.nodes[String(id)]?.icon
      const planned = id === next ? 'next' : waiting.has(id) ? 'later' : undefined
      return {
        ...point,
        x: point.x * SPREAD,
        y: point.y * SPREAD,
        radius: RADIUS[tree.nodes[String(id)]?.point ?? 'small'] * (id === next ? NEXT_GROWS : 1),
        ...(planned ? { planned } : {}),
        ...(soon.has(id) ? { order: numbers.get(id) } : {}),
        ...(icon ? { icon: `atlas/${icon}` } : {})
      }
    }
  )
  const byDrawn = new Map(drawn.map((point) => [point.node.id, point]))
  const points = drawn.map((point): MainPoint => {
    const { id } = point.node
    const node = tree.nodes[String(id)]
    const at = point.marked ? (node?.options.findIndex((one) => one.id === options[id]) ?? -1) : -1
    return {
      ...point,
      point: node?.point ?? 'small',
      title: titleOf(id),
      aside: asideOf(point, byDrawn),
      ...(at >= 0 ? { choice: at + 1 } : {})
    }
  })
  const bends = tree.bends?.map(([from, to, radius]) => [from, to, radius * SPREAD] as const)
  return {
    points,
    byId: new Map(points.map((point) => [point.node.id, point])),
    // The way of the person over the others.
    lines: linesBetween(byDrawn, bends).toSorted((a, b) => wayOf(a) - wayOf(b)),
    all: boxOf(points),
    ...(tree.icon ? { emblem: tree.icon } : {})
  }
}

/** In pixels: small beside the space around it, and never too small to tell what it is. */
export function halfOf(point: MainPoint, scale: number): number {
  const least = LEAST[point.point] * Math.max(LEAST_FAR, Math.min(1, scale / READ_FROM))
  return Math.max(point.radius * scale, point.planned === 'next' ? least * NEXT_GROWS : least)
}

const SIDE = 230
/** In pixels, from the point to the side of the map: its number and half of its name fit. */
const ROOM = 96
/** How close the map opens: near enough to read, with the tree from side to side where it fits. */
const OPENS = { least: 0.15, most: 0.19 }
/** The way goes up, so more of what comes than of what is done is in sight. */
const POINT_AT = 0.03

/** Close to one point, in the middle of what nothing covers. */
export function nearCamera(
  { all }: MainScene,
  frame: Size,
  at: { x: number; y: number },
  free: Part | null = null
): Camera {
  const { minX, maxX } = all
  const size = free ? sizeOf(free) : frame
  const wide = size.width / (maxX - minX + SIDE * 2)
  const scale = Math.min(OPENS.most, Math.max(OPENS.least, wide))
  const middle = (minX + maxX) / 2
  const half = size.width / 2 / scale
  const past = Math.max(
    0,
    (maxX - minX) / 2 + SIDE - half,
    Math.abs(at.x - middle) + ROOM / scale - half
  )
  return lookFrom(free, frame, {
    x: Math.max(middle - past, Math.min(middle + past, at.x)),
    y: at.y - (size.height / scale) * POINT_AT,
    scale
  })
}
