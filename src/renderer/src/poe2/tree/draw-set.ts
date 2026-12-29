import type { TreePoint } from './tree-scene'

const known = new Map<string, string>()

/** A colour of the theme, for what is drawn and not styled. Read once: asking the page is slow. */
export function themeColor({ canvas }: CanvasRenderingContext2D, name: string): string {
  // A copy kept out of the page has no theme of its own.
  const read = (): string => {
    const own = getComputedStyle(canvas).getPropertyValue(name)
    const page = own ? null : document.querySelector('.poe2')
    return (page ? getComputedStyle(page).getPropertyValue(name) : own).trim()
  }
  const color = known.get(name) ?? read()
  if (color) {
    known.set(name, color)
  }
  return color
}
export const setColor = (context: CanvasRenderingContext2D, set: 1 | 2): string =>
  themeColor(context, `--poe2-set-${set}`)

const FULL_TURN = Math.PI * 2

/** The shape of each set, as system/SetMark.tsx has it: one stands on its corner, two has six sides. */
function shape(
  context: CanvasRenderingContext2D,
  set: 1 | 2,
  x: number,
  y: number,
  half: number
): void {
  const sides = set === 1 ? 4 : 6
  const reach = half * (set === 1 ? 1.32 : 1.14)
  context.beginPath()
  for (let at = 0; at < sides; at += 1) {
    const angle = (FULL_TURN * at) / sides - Math.PI / 2
    context.lineTo(x + Math.cos(angle) * reach, y + Math.sin(angle) * reach)
  }
  context.closePath()
}

/** The shape and the colour of the set, and its number for who does not tell the colours apart.
 *  One put in each set has a half of each. */
export function drawSet(
  context: CanvasRenderingContext2D,
  { x, y, set, marked, planned, numbered }: TreePoint,
  half: number,
  /** Its number is said once, beside the group. */
  isPlain = false
): void {
  const sets = set === 'both' ? ([1, 2] as const) : set ? [set] : []
  const turn = FULL_TURN / Math.max(1, sets.length)
  const ring = half + 1.5
  const isNext = planned === 'next' && !numbered
  const badge = Math.max(4.5, Math.min(11, half * 0.42))
  if (isNext && sets.length > 0) {
    // The ember of the next one goes around the colour of its set, apart from its neighbours.
    for (const [style, wide, out] of [
      [themeColor(context, '--poe2-set-ink'), 9, 3.5],
      [themeColor(context, '--poe2-accent'), 2, 5.5]
    ] as const) {
      context.strokeStyle = style
      context.lineWidth = wide
      context.beginPath()
      context.arc(x, y, half + out, 0, FULL_TURN)
      context.stroke()
    }
  }
  sets.forEach((one, at) => {
    const from = Math.PI / 2 + turn * at
    context.strokeStyle = setColor(context, one)
    context.lineWidth = marked || isNext ? 3 : 2
    context.setLineDash(marked || isNext ? [] : [4, 3])
    if (sets.length === 1) {
      shape(context, one, x, y, ring)
    } else {
      context.beginPath()
      context.arc(x, y, ring, from, from + turn)
    }
    context.stroke()
    context.setLineDash([])
  })
  // The next one says its set from any distance.
  if (isPlain || (half < 6 && !isNext)) {
    return
  }
  context.font = `700 ${badge * 1.6}px sans-serif`
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  sets.forEach((one, at) => {
    const atX = sets.length === 1 ? x + ring * 0.8 : x - ring * 0.72 + at * ring * 1.44
    const atY = y + ring * 0.72
    shape(context, one, atX, atY, badge)
    context.fillStyle = setColor(context, one)
    context.fill()
    context.strokeStyle = themeColor(context, '--poe2-set-ink')
    context.lineWidth = 1.2
    context.stroke()
    context.fillStyle = themeColor(context, '--poe2-set-ink')
    context.fillText(String(one), atX, atY + badge * 0.08)
  })
  context.textAlign = 'start'
}
