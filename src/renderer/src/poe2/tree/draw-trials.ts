import type { Camera, Size } from './tree-camera'
import type { TreePoint, TreeScene } from './tree-scene'
import type { NameBox } from './draw-names'

/** Under this the points touch each other, and a number would be of nobody. */
const FROM = 0.02
/** Pixels, as the map opens and from near. */
const SIZES = [11, 13] as const
const NEAR = 0.07
/** The cost of leaning on something else that has to be read. */
const CROWDED = 9
const HALO = '#0d0a09'
const COLORS = { taken: '#a89a83', ahead: '#e8dcc6', next: '#ffb37d' } as const
/** Around the point, beginning at the calmest corner and going from it to both sides. */
const TURNS = 16
const AROUND = Array.from({ length: TURNS }, (_, at) => {
  const turn = -Math.PI / 4 + ((at % 2 ? 1 : -1) * Math.ceil(at / 2) * Math.PI * 2) / TURNS
  return { x: Math.cos(turn), y: Math.sin(turn) }
})
/** How far from the frame, in letters: away from it only where the points are close together. */
const APART = [0.8, 1.4, 2.3, 3.2] as const

type Spot = { x: number; y: number }

/** How near a spot is to the line between two points. */
function awayFrom({ x, y }: Spot, a: Spot, b: Spot): number {
  const [dx, dy] = [b.x - a.x, b.y - a.y]
  const along = Math.max(
    0,
    Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1))
  )
  return Math.hypot(x - a.x - dx * along, y - a.y - dy * along)
}

/** When to take each point of the ascendancy: a small number beside its frame, with no plate behind it,
 *  so that it never looks like the next point of the tree. */
export function drawTrials(
  context: CanvasRenderingContext2D,
  scene: TreeScene,
  names: readonly NameBox[],
  view: {
    camera: Camera
    size: Size
    /** Half of a point as it is drawn, in pixels. */
    halfOf: (point: TreePoint) => number
  }
): void {
  const { camera, size, halfOf } = view
  if (camera.scale < FROM || scene.trials.length === 0) {
    return
  }
  const at = ({ x, y }: Spot): Spot => ({
    x: (x - camera.x) * camera.scale + size.width / 2,
    y: (y - camera.y) * camera.scale + size.height / 2
  })
  const around = scene.points.filter(({ node }) => node.ascendancy)
  const placed: Spot[] = []
  const px = SIZES[camera.scale < NEAR ? 0 : 1]
  context.font = `600 ${px}px 'Poe2 Inter', Arial, sans-serif`
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  context.lineJoin = 'round'
  context.lineCap = 'round'
  for (const point of scene.trials) {
    const middle = at(point)
    const half = halfOf(point)
    const costOf = (spot: Spot): number => {
      const overName = names.some(
        ({ x, y, half }) => Math.abs(spot.x - x) < half + 5 && Math.abs(spot.y - y) < 15
      )
      const overNumber = placed.some((one) => Math.hypot(one.x - spot.x, one.y - spot.y) < px)
      const overPoint = around.some((other) => {
        const there = at(other)
        return (
          other !== point &&
          Math.hypot(there.x - spot.x, there.y - spot.y) < halfOf(other) + px * 0.45
        )
      })
      const overLine = point.node.edges.some((id) => {
        const other = scene.byId.get(id)
        return other?.node.ascendancy && awayFrom(spot, middle, at(other)) < px * 0.45
      })
      return Number(overName || overNumber || overPoint) * CROWDED + Number(overLine) * 0.6
    }
    const [best] = APART.flatMap((apart, step) =>
      AROUND.map(({ x, y }, turn) => {
        const reach = half + px * apart
        const spot = { x: middle.x + x * reach, y: middle.y + y * reach }
        // The ember of a note is in the first corner.
        const isNoted = point.noted && step === 0 && turn < 2
        return { spot, step, cost: costOf(spot) + step + turn / 40 + (isNoted ? 4 : 0) }
      })
    ).toSorted((a, b) => a.cost - b.cost)
    if (!best || best.cost >= CROWDED || !point.trial) {
      continue
    }
    const { x, y } = best.spot
    placed.push(best.spot)
    if (best.step > 0) {
      const far = Math.hypot(x - middle.x, y - middle.y)
      const along = (from: number): [number, number] => [
        middle.x + ((x - middle.x) * from) / far,
        middle.y + ((y - middle.y) * from) / far
      ]
      context.strokeStyle = '#e8dcc680'
      context.lineWidth = 1
      context.beginPath()
      context.moveTo(...along(half + 1))
      context.lineTo(...along(far - px * 0.55))
      context.stroke()
    }
    const color = COLORS[point.trial.state]
    context.strokeStyle = HALO
    if (point.trial.state === 'taken') {
      const tick = new Path2D(`M${x - 3.6} ${y + 0.3}l2.5 2.6l4.8 -5.4`)
      context.lineWidth = 4
      context.stroke(tick)
      context.strokeStyle = color
      context.lineWidth = 1.5
      context.stroke(tick)
    } else {
      const words = String(point.trial.place)
      context.lineWidth = 3.5
      context.strokeText(words, x, y)
      context.fillStyle = color
      context.fillText(words, x, y)
    }
  }
  context.lineCap = 'butt'
  context.textAlign = 'start'
}
