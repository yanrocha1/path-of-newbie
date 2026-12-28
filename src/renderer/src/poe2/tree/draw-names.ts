import type { Free } from '../map-room/use-free'
import { themeColor } from './draw-set'
import { stateOf } from './scene-cells'
import type { Camera, Size } from './tree-camera'
import type { TreePoint, TreeScene } from './tree-scene'
import { startName } from './tree-words'

/** The person's names show from far, the others only where there is room to read them. */
const OWN_FROM = 0.05
const ALL_FROM = 0.17
const FAMILY = "'Poe2 Inter', Arial, sans-serif"
const FONTS = {
  next: `600 17px ${FAMILY}`,
  keystone: `600 14.5px ${FAMILY}`,
  other: `500 13px ${FAMILY}`
} as const
const HEIGHT = 19
const PAD = 5
/** Between two names one over the other, or they read as one text. */
const APART = 2
/** From the edge of the point to its name. */
const OFF = 6
const EDGE = 6
/** The next point is drawn larger than its frame, and with a ring around it. */
const LEAST_NEXT = 31
const COLORS = {
  on: '--poe2-text',
  next: '--poe2-text',
  later: '--poe2-muted',
  off: '--poe2-quiet'
} as const
/** Where two do not fit: where to go comes before where they have been. */
const RANK = { next: 0, later: 1, on: 2, off: 3 } as const

const widths = new Map<string, number>()

function widthOf(context: CanvasRenderingContext2D, name: string): number {
  const key = `${context.font} ${name}`
  const known = widths.get(key)
  if (known !== undefined) {
    return known
  }
  const width = context.measureText(name).width
  // Measured before the app's own letters arrive it would stay wrong.
  if (document.fonts.status === 'loaded') {
    widths.set(key, width)
  }
  return width
}

export function nameOf({ node }: TreePoint): string {
  return startName(node) ?? node.name
}

const isNamed = ({ node }: TreePoint): boolean =>
  node.kind === 'notable' || node.kind === 'keystone'

/** A name on the screen, around its middle. */
export type NameBox = { x: number; y: number; half: number }

type View = { x: number; y: number; reach: number; point: TreePoint }

/** How far a point is from the plate of a name, less than nothing being under it. */
const awayFrom = (plate: NameBox, { x, y, reach }: View): number =>
  Math.hypot(
    Math.max(0, Math.abs(x - plate.x) - plate.half),
    Math.max(0, Math.abs(y - plate.y) - HEIGHT / 2)
  ) - reach

/** Names beside the big points, on a dark plate; one that would cover another, or a point that
 *  matters, waits for the person to come closer. */
export function drawNames(
  context: CanvasRenderingContext2D,
  scene: TreeScene,
  plain: readonly TreePoint[],
  camera: Camera,
  size: Size,
  over: Free = null
): readonly NameBox[] {
  const { scale } = camera
  if (scale < OWN_FROM) {
    return []
  }
  const onScreen = (points: readonly TreePoint[]): readonly View[] =>
    points.flatMap((point) => {
      const x = (point.x - camera.x) * scale + size.width / 2
      const y = (point.y - camera.y) * scale + size.height / 2
      const reach = Math.max(point.radius * scale, stateOf(point) === 'next' ? LEAST_NEXT : 0)
      const isNear = x > -reach && y > -reach && x < size.width + reach && y < size.height + reach
      return isNear ? { x, y, reach, point } : []
    })
  const own = onScreen([...scene.marked, ...scene.planned])
  const others = scale >= ALL_FROM ? onScreen(plain) : []
  const wanted = [...own, ...others]
    .filter(
      ({ point }) =>
        isNamed(point) &&
        point.node.name &&
        // From far only what they have and the one to take now: the column names the others.
        (stateOf(point) !== 'later' || scale >= ALL_FROM)
    )
    .sort(
      ({ point: a }, { point: b }) =>
        RANK[stateOf(a)] - RANK[stateOf(b)] ||
        Number(b.node.kind === 'keystone') - Number(a.node.kind === 'keystone')
    )
  // Where to go next is never touched, however small it is.
  const ownNamed = own.filter(({ point }) => isNamed(point) || stateOf(point) === 'next')
  const taken: NameBox[] = []
  const seen = over?.free ?? { left: 0, right: size.width }
  const words = over?.words
  const ground = themeColor(context, '--poe2-behind-words')
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  for (const view of wanted) {
    const { point, x, y, reach } = view
    const state = stateOf(point)
    context.font =
      FONTS[state === 'next' ? 'next' : point.node.kind === 'keystone' ? 'keystone' : 'other']
    const half = widthOf(context, point.node.name) / 2 + PAD
    const isClear = (plate: NameBox, points: readonly View[]): boolean =>
      plate.x - half >= seen.left + EDGE &&
      plate.x + half <= seen.right - EDGE &&
      !(words && plate.x - half < words.right && plate.y - HEIGHT / 2 < words.bottom) &&
      !taken.some(
        (one) =>
          Math.abs(plate.x - one.x) < half + one.half && Math.abs(plate.y - one.y) < HEIGHT + APART
      ) &&
      points.every((other) => other.point === point || awayFrom(plate, other) >= 0)
    const plates = [
      { x: x + reach + OFF + half, y, half },
      { x: x - reach - OFF - half, y, half },
      { x, y: y + reach + HEIGHT / 2 + 3, half }
    ]
    const plate =
      // At its right, as its number in the Atlas, even over the small points of the way.
      (state === 'next' && isClear(plates[0]!, ownNamed) ? plates[0] : undefined) ??
      plates.find((one) => isClear(one, state === 'off' ? [...own, ...others] : own)) ??
      // Between the person's own there are small points all along: a name may lie over those.
      (state === 'off' || point.order !== undefined
        ? undefined
        : plates.find((one) => isClear(one, ownNamed))) ??
      // The next one always says its name, over whatever is there.
      (state === 'next' ? plates[0] : undefined)
    if (!plate) {
      continue
    }
    taken.push(plate)
    context.fillStyle = ground
    context.fillRect(plate.x - half, plate.y - HEIGHT / 2, half * 2, HEIGHT)
    context.fillStyle = themeColor(context, COLORS[state])
    context.fillText(point.node.name, plate.x, plate.y + 1)
  }
  context.textAlign = 'start'
  return taken
}
