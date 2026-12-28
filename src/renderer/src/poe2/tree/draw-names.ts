import { stateOf } from './scene-cells'
import type { Camera, Size } from './tree-camera'
import type { TreePoint, TreeScene } from './tree-scene'
import { startName } from './tree-words'

/** The person's names show from far, the others only where there is room to read them. */
const OWN_FROM = 0.05
const ALL_FROM = 0.17
const FONT_BIG = "650 15px 'Poe2 Inter', Arial, sans-serif"
const FONT = "550 13px 'Poe2 Inter', Arial, sans-serif"
const HEIGHT = 17
/** Between two names one over the other, or they read as one text. */
const APART = 4
const EDGE = 6
/** The ring of the next point is this big on the screen, even from far. */
const LEAST_NEXT = 10
const COLORS = { on: '#ffe3b8', next: '#ffb37d', later: '#b9d3e6', off: '#c9bba6' } as const
const HALO = '#0d0a09'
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

/** Names under the big points; one that would cover another waits for the person to come closer. */
export function drawNames(
  context: CanvasRenderingContext2D,
  scene: TreeScene,
  plain: readonly TreePoint[],
  camera: Camera,
  size: Size
): readonly NameBox[] {
  const { scale } = camera
  if (scale < OWN_FROM) {
    return []
  }
  const wanted = [...scene.marked, ...scene.planned, ...(scale >= ALL_FROM ? plain : [])]
    .filter(isNamed)
    .sort(
      (a, b) =>
        RANK[stateOf(a)] - RANK[stateOf(b)] ||
        Number(b.node.kind === 'keystone') - Number(a.node.kind === 'keystone')
    )
  const own = [...scene.marked, ...scene.planned]
  // Where to go next is never touched, however small it is.
  const ownNamed = own.filter((point) => isNamed(point) || stateOf(point) === 'next')
  /** Over another point's frame a name says nothing well; closer, both fit. Those of the person and of
   *  the way only keep off each other: between them there are small points all along. */
  const isOverPoint = (point: TreePoint, x: number, y: number, half: number): boolean =>
    (stateOf(point) === 'off' || point.order !== undefined ? [plain, own] : [ownNamed]).some(
      (points) =>
        points.some((other) => {
          const across = Math.abs((other.x - camera.x) * scale + size.width / 2 - x) - half
          const down = Math.abs((other.y - camera.y) * scale + size.height / 2 - y) - HEIGHT / 2
          const radius = other.radius * scale
          const reach = stateOf(other) === 'next' ? Math.max(radius, LEAST_NEXT) : radius
          return other !== point && Math.hypot(Math.max(0, across), Math.max(0, down)) < reach
        })
    )
  const taken: NameBox[] = []
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  context.lineJoin = 'round'
  context.lineWidth = 4
  context.strokeStyle = HALO
  for (const point of wanted) {
    const at = Math.round((point.x - camera.x) * scale + size.width / 2)
    const middle = (point.y - camera.y) * scale + size.height / 2
    const y = Math.round(middle + Math.max(8, point.radius * scale) + HEIGHT / 2 + 3)
    if (at < 0 || at > size.width || y < -8 || y > size.height + 8 || !point.node.name) {
      continue
    }
    context.font = point.node.kind === 'keystone' ? FONT_BIG : FONT
    const half = widthOf(context, point.node.name) / 2 + 4
    // Beside the edge it moves in, so that no name is cut.
    const x = Math.max(half + EDGE, Math.min(size.width - half - EDGE, at))
    if (
      taken.some(
        (one) => Math.abs(x - one.x) < half + one.half && Math.abs(y - one.y) < HEIGHT + APART
      ) ||
      (stateOf(point) !== 'next' && isOverPoint(point, x, y, half))
    ) {
      continue
    }
    taken.push({ x, y, half })
    context.strokeText(point.node.name, x, y)
    context.fillStyle = COLORS[stateOf(point)]
    context.fillText(point.node.name, x, y)
  }
  context.textAlign = 'start'
  return taken
}
