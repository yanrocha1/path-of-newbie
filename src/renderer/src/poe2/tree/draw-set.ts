import type { TreePoint } from './tree-scene'

export const SET_COLORS = { 1: '#ff5f57', 2: '#5fd35f' } as const
const DARK = '#17120f'
const NEXT = '#ffb37d'
const FULL_TURN = Math.PI * 2

/** The ring in the game's colour of the set, and its number for who does not tell the colours apart.
 *  One put in each set has a half of each. */
export function drawSet(
  context: CanvasRenderingContext2D,
  { x, y, set, marked, planned, numbered }: TreePoint,
  half: number
): void {
  const sets = set === 'both' ? ([1, 2] as const) : set ? [set] : []
  const turn = FULL_TURN / Math.max(1, sets.length)
  const ring = half + 1.5
  const isNext = planned === 'next' && !numbered
  const badge = Math.max(4.5, Math.min(11, half * 0.42))
  if (isNext && sets.length > 0) {
    // The ember of the next one goes around the colour of its set, apart from its neighbours.
    for (const [style, wide, out] of [
      [DARK, 9, 3.5],
      [NEXT, 2, 5.5]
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
    context.strokeStyle = SET_COLORS[one]
    context.lineWidth = marked || isNext ? 3 : 2
    context.setLineDash(marked || isNext ? [] : [4, 3])
    context.beginPath()
    context.arc(x, y, ring, from, from + turn)
    context.stroke()
    context.setLineDash([])
  })
  // The next one says its set from any distance.
  if (half < 6 && !isNext) {
    return
  }
  context.font = `700 ${badge * 1.6}px sans-serif`
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  sets.forEach((one, at) => {
    const atX = x - ring * 0.72 + at * ring * 1.44
    const atY = y + ring * 0.72
    context.beginPath()
    context.arc(atX, atY, badge, 0, FULL_TURN)
    context.fillStyle = SET_COLORS[one]
    context.fill()
    context.strokeStyle = DARK
    context.lineWidth = 1.2
    context.stroke()
    context.fillStyle = DARK
    context.fillText(String(one), atX, atY + badge * 0.08)
  })
  context.textAlign = 'start'
}
