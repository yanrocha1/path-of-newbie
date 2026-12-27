type Box = {
  readonly left: number
  readonly top: number
  readonly right: number
  readonly bottom: number
}
type Size = { readonly width: number; readonly height: number }

export type TipPlace = { readonly left: number; readonly top: number; readonly maxHeight: number }

const GAP = 12
const EDGE = 8

const clamp = (value: number, least: number, most: number): number =>
  Math.max(least, Math.min(value, Math.max(least, most)))

/** Beside what it is about, never over it: on the first side where it fits, else on the roomiest one
 *  with its height cut to what is there. Always whole inside the window. */
export function placeTip(
  about: Box,
  tip: Size,
  window: Size,
  leftEdge: number | null = null
): TipPlace {
  const across = window.width - 2 * EDGE
  const down = window.height - 2 * EDGE
  const under = window.height - EDGE - about.bottom - GAP
  const over = about.top - GAP - EDGE
  const last = window.width - EDGE - tip.width
  if (leftEdge !== null && leftEdge <= last && tip.height <= Math.max(under, over)) {
    return {
      left: clamp(about.left, leftEdge, last),
      top: tip.height <= under ? about.bottom + GAP : about.top - GAP - tip.height,
      maxHeight: down
    }
  }
  const top = clamp(about.top - EDGE, EDGE, window.height - EDGE - Math.min(tip.height, down))
  const right = about.right + GAP
  const left = about.left - GAP - tip.width
  const beside = { top, maxHeight: down }
  const fitsBeside = tip.height <= down
  if (fitsBeside && right + tip.width <= window.width - EDGE) {
    return { left: right, ...beside }
  }
  if (fitsBeside && left >= EDGE) {
    return { left, ...beside }
  }
  const middle = clamp((about.left + about.right - tip.width) / 2, EDGE, EDGE + across - tip.width)
  const isUnder = tip.height <= under || under >= over
  const room = isUnder ? under : over
  const sides = [
    { room: window.width - EDGE - right, left: right },
    { room: about.left - GAP - EDGE, left }
  ]
  const side = sides.find(({ room: width }) => width >= tip.width)
  if (side && tip.height > room) {
    return { left: side.left, top: EDGE, maxHeight: down }
  }
  const maxHeight = Math.max(0, Math.min(down, room))
  return {
    left: middle,
    top: isUnder ? about.bottom + GAP : about.top - GAP - Math.min(tip.height, maxHeight),
    maxHeight
  }
}
