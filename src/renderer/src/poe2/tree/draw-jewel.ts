import type { TreePoint } from './tree-scene'

const FULL_TURN = Math.PI * 2
const GEM = [
  [-0.7, -0.45],
  [-0.35, -0.85],
  [0.35, -0.85],
  [0.7, -0.45],
  [0, 0.95]
] as const

/** A jewel the game's drawings have none for: a cut stone, never an empty socket. */
export function drawGem(
  context: CanvasRenderingContext2D,
  { x, y }: TreePoint,
  half: number
): void {
  context.beginPath()
  GEM.forEach(([atX, atY]) => context.lineTo(x + atX * half, y + atY * half))
  context.closePath()
  context.fillStyle = '#5b4a7d'
  context.fill()
  context.strokeStyle = '#d9c9ff'
  context.lineWidth = Math.max(1, half * 0.12)
  context.moveTo(x - 0.7 * half, y - 0.45 * half)
  context.lineTo(x + 0.7 * half, y - 0.45 * half)
  context.stroke()
}

/** The person's own, told from the guide's by the ember around it. */
export function drawMine(
  context: CanvasRenderingContext2D,
  { x, y }: TreePoint,
  half: number,
  tone: string
): void {
  context.beginPath()
  context.arc(x, y, half + 1.5, 0, FULL_TURN)
  context.strokeStyle = tone
  context.lineWidth = Math.max(1.5, half * 0.09)
  context.stroke()
}
