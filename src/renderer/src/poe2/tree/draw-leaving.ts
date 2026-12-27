import type { TreePoint } from './tree-scene'

const LEAVING = '#ff6b57'
/** Beside the red and the green of the sets of weapons, one that is neither. */
const LEAVING_IN_SETS = '#f3ead8'
const DARK = '#17120f'

/** A point to give back: a ring of its own, and a minus on it for who does not see the colour. */
export function drawLeaving(
  context: CanvasRenderingContext2D,
  { x, y }: TreePoint,
  half: number,
  hasSets: boolean
): void {
  const tone = hasSets ? LEAVING_IN_SETS : LEAVING
  context.strokeStyle = tone
  context.lineWidth = 2.4
  context.beginPath()
  context.arc(x, y, half + 2.5, 0, Math.PI * 2)
  context.stroke()
  const badge = Math.max(5, half * 0.3)
  const [atX, atY] = [x + (half + 2.5) * 0.7, y + (half + 2.5) * 0.7]
  context.beginPath()
  context.arc(atX, atY, badge, 0, Math.PI * 2)
  context.fillStyle = tone
  context.fill()
  context.strokeStyle = DARK
  context.lineWidth = Math.max(1.6, badge * 0.3)
  context.beginPath()
  context.moveTo(atX - badge * 0.55, atY)
  context.lineTo(atX + badge * 0.55, atY)
  context.stroke()
}
