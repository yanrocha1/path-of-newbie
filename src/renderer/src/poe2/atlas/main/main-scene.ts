import type { AtlasPointKind, AtlasTree } from '../../../../../shared/poe2/atlas'
import { boxOf, linesBetween, placePoints } from '../../tree/tree-scene'
import type { Box, TreeLine, TreePoint } from '../../tree/tree-scene'
import type { Camera, Size } from '../../tree/tree-camera'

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
/** The next points that say their number; more is a heap of numbers. */
export const SOON = 6
const NEXT_GROWS = 1.25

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

/** The direction farthest from its lines, the upper right one when many are as good. */
function asideOf(point: TreePoint, byId: ReadonlyMap<number, TreePoint>): number {
  const taken = [...byId.values()]
    .filter(({ node }) => node.edges.includes(point.node.id) || point.node.edges.includes(node.id))
    .map((other) => Math.atan2(other.y - point.y, other.x - point.x))
  const from = -Math.PI / 4
  let best = { angle: from, room: -1 }
  for (let turn = 0; turn < PLACES; turn += 1) {
    const angle = from + ((turn % 2 ? -1 : 1) * Math.ceil(turn / 2) * TURN) / PLACES
    const room = Math.min(
      Math.PI / 3,
      ...taken.map((one) => Math.abs(Math.atan2(Math.sin(one - angle), Math.cos(one - angle))))
    )
    if (room > best.room + 0.01) {
      best = { angle, room }
    }
  }
  return best.angle
}

export function mainScene(props: {
  tree: AtlasTree
  placed: readonly number[]
  options: Readonly<Record<string, string>>
  left: readonly number[]
  numbers: ReadonlyMap<number, number>
  titleOf: (id: number) => string
}): MainScene {
  const { tree, placed, options, left, numbers, titleOf } = props
  const waiting = new Set(left)
  const soon = new Set(left.filter((id) => numbers.has(id)).slice(0, SOON))
  const drawn = placePoints(tree, new Set([...tree.starts, ...placed]), null).map(
    (point): TreePoint => {
      const { id } = point.node
      const icon = tree.nodes[String(id)]?.icon
      const planned = id === left[0] ? 'next' : waiting.has(id) ? 'later' : undefined
      return {
        ...point,
        x: point.x * SPREAD,
        y: point.y * SPREAD,
        radius: RADIUS[tree.nodes[String(id)]?.point ?? 'small'],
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
    lines: linesBetween(byDrawn, bends),
    all: boxOf(points),
    ...(tree.icon ? { emblem: tree.icon } : {})
  }
}

/** In pixels: small beside the space around it, and never too small to tell what it is. */
export function halfOf(point: MainPoint, scale: number): number {
  const half = Math.max(RADIUS[point.point] * scale, LEAST[point.point])
  return point.planned === 'next' ? half * NEXT_GROWS : half
}

const SIDE = 230
const FARTHEST = 0.118
const CLOSEST = 0.28

/** The scale at which the tree is as wide as the frame; in a narrow one it goes on past the sides. */
export function wideScale({ all }: MainScene, { width }: Size): number {
  return Math.min(CLOSEST, Math.max(FARTHEST, width / (all.maxX - all.minX + SIDE * 2)))
}

type At = { readonly x: number; readonly y: number }
/** Where the map opens: at a point, or at a whole stretch with the point in sight. */
export type Home = At & { readonly band?: { readonly minY: number; readonly maxY: number } }

/** Where the point stands in the frame: a little high, as its card and what is done go below. */
const POINT_AT = 0.08
/** In a low frame, this near its top: the card takes the rest. */
export const LOW_FRAME = 420
const POINT_FROM_TOP = 54
/** Above and below a stretch, in the tree's units. */
const AROUND = 400

/** The same view, with the point high enough for its card to lie under it. */
export const underTop = (camera: Camera, { height }: Size, at: At): Camera => ({
  ...camera,
  y: at.y + (height / 2 - POINT_FROM_TOP) / camera.scale
})

/** The whole width around a height of the tree, or around a point where the width does not fit. */
export function wideCamera(scene: MainScene, size: Size, at: At): Camera {
  const { minX, maxX } = scene.all
  const scale = wideScale(scene, size)
  const middle = (minX + maxX) / 2
  const past = Math.max(0, (maxX - minX) / 2 + SIDE - size.width / 2 / scale)
  return { x: Math.max(middle - past, Math.min(middle + past, at.x)), y: at.y, scale }
}

export function homeCamera(scene: MainScene, size: Size, { band, ...at }: Home): Camera {
  const camera = wideCamera(scene, size, at)
  const half = size.height / 2 / camera.scale
  if (!band) {
    return size.height < LOW_FRAME
      ? underTop(camera, size, at)
      : { ...camera, y: at.y + half * 2 * POINT_AT }
  }
  const [top, bottom] = [band.minY - AROUND + half, band.maxY + AROUND - half]
  return {
    ...camera,
    y: top >= bottom ? (top + bottom) / 2 : Math.max(top, Math.min(bottom, at.y))
  }
}
