import type { Size } from '../../tree/tree-camera'

type Round = { x: number; y: number; half: number }

const FONT = "600 15px 'Poe2 Inter', Arial, sans-serif"
const HEIGHT = 30
const PAD = 11
const EDGE = 6

/** The name of one point on its own dark strip, on the side where it covers the least; `onlyClear`: or nowhere. */
export function drawName(
  context: CanvasRenderingContext2D,
  name: string,
  of: Round,
  points: readonly Round[],
  size: Size,
  onlyClear: boolean
): void {
  context.font = FONT
  const width = context.measureText(name).width + PAD * 2
  const wanted = [
    { x: of.x - width / 2, y: of.y + of.half + 6 },
    { x: of.x - width / 2, y: of.y - of.half - 6 - HEIGHT },
    { x: of.x + of.half + 6, y: of.y - HEIGHT / 2 },
    { x: of.x - of.half - 6 - width, y: of.y - HEIGHT / 2 }
  ]
  let best = { x: 0, y: 0, covered: 0, cost: Infinity }
  for (const one of wanted) {
    const x = Math.max(EDGE, Math.min(size.width - width - EDGE, one.x))
    const y = Math.max(EDGE, Math.min(size.height - HEIGHT - EDGE, one.y))
    const covered = points.filter(
      (point) =>
        Math.hypot(
          point.x - Math.max(x, Math.min(x + width, point.x)),
          point.y - Math.max(y, Math.min(y + HEIGHT, point.y))
        ) <
        point.half + 2
    ).length
    const cost = covered * 100 + Math.hypot(x - one.x, y - one.y)
    if (cost < best.cost) {
      best = { x, y, covered, cost }
    }
  }
  if (onlyClear && best.covered > 0) {
    return
  }
  context.fillStyle = '#1a1918f0'
  context.strokeStyle = '#59524c'
  context.lineWidth = 1
  context.beginPath()
  context.rect(best.x, best.y, width, HEIGHT)
  context.fill()
  context.stroke()
  context.fillStyle = '#ffcfaa'
  context.textAlign = 'left'
  context.textBaseline = 'middle'
  context.fillText(name, best.x + PAD, best.y + HEIGHT / 2 + 1)
}
