import { themeColor } from '../draw-set'
import { threadOf, type Placed } from './place-words'
import type { WordBox } from './word-room'

/** From farther than this a thin line goes to the point. */
const BESIDE = 13

function drawThread(
  context: CanvasRenderingContext2D,
  from: { x: number; y: number; reach: number },
  box: WordBox
): void {
  const { x1, y1, x2, y2 } = threadOf(from, box)
  context.beginPath()
  context.moveTo(x1, y1)
  context.lineTo(x2, y2)
  context.globalAlpha = 0.5
  context.strokeStyle = themeColor(context, '--poe2-text')
  context.lineWidth = 1
  context.stroke()
  context.globalAlpha = 1
}

export type Named = {
  name: string
  font: string
  from: { x: number; y: number; reach: number }
  place: Placed
  tone: number
  isLarge: boolean
}

export function drawName(context: CanvasRenderingContext2D, named: Named): void {
  const { name, font, from, place, tone, isLarge } = named
  const { box, apart } = place
  if (apart > BESIDE) {
    drawThread(context, from, box)
  }
  context.save()
  context.font = font
  context.fillStyle = themeColor(context, '--poe2-text')
  context.globalAlpha = tone
  context.shadowColor = themeColor(context, '--poe2-background')
  context.shadowBlur = isLarge ? 9 : 4
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  // The second time only makes its shadow darker.
  for (let time = isLarge ? 0 : 1; time < 2; time += 1) {
    context.fillText(name, box.x, box.y + 1)
  }
  context.restore()
}
