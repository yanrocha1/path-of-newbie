import type { TreePoint } from '../tree/tree-scene'
import { setColor } from '../tree/draw-set'
import type { Spot } from './number-places'

/** From a point to its number, when the number had to step aside. */
export type Lead = { readonly from: Spot; readonly to: Spot; readonly set: TreePoint['set'] }

const COMMON = '#ffb37d'
const HALO = '#0d0a09'

/** Under the numbers, in the screen's pixels. */
export function drawLeads(context: CanvasRenderingContext2D, leads: readonly Lead[]): void {
  const density = window.devicePixelRatio || 1
  context.setTransform(density, 0, 0, density, 0, 0)
  for (const { from, to, set } of leads) {
    const color = set === 1 || set === 2 ? setColor(context, set) : COMMON
    for (const [style, wide] of [
      [HALO, 2],
      [color, 0]
    ] as const) {
      context.strokeStyle = style
      context.fillStyle = style
      context.lineWidth = 1.5 + wide
      context.beginPath()
      context.moveTo(from.x, from.y)
      context.lineTo(to.x, to.y)
      context.stroke()
      context.beginPath()
      context.arc(from.x, from.y, 2.5 + wide / 2, 0, Math.PI * 2)
      context.fill()
    }
  }
}
