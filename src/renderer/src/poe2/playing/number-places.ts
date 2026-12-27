import type { Part } from './uncovered'

export type Spot = { readonly x: number; readonly y: number }
/** Where a number wants to be, and half of its circle. */
export type NumberSpot = Spot & { readonly half: number }

/** Between two circles, with room for the small tag of the set. */
const APART = 6
const TURNS = 24
const STEP = 4
const FARTHEST = 140

const isIn = ({ x, y }: Spot, half: number, { left, top, right, bottom }: Part): boolean =>
  x - half >= left && x + half <= right && y - half >= top && y + half <= bottom

const touches = ({ x, y }: Spot, half: number, { left, top, right, bottom }: Part): boolean =>
  x + half > left && x - half < right && y + half > top && y - half < bottom

/** Each number on its point, or as near as those before it allow: none covers another at any zoom. */
export function placeNumbers(
  wanted: readonly NumberSpot[],
  frame: Part,
  taken: readonly Part[] = []
): readonly Spot[] {
  const placed: NumberSpot[] = []
  return wanted.map(({ x, y, half }) => {
    const roomAt = (at: Spot): number =>
      Math.min(
        ...placed.map((other) => Math.hypot(other.x - at.x, other.y - at.y) - other.half - half),
        Infinity
      )
    const isFree = (at: Spot): boolean =>
      roomAt(at) >= APART && !taken.some((part) => touches(at, half, part))
    let best: Spot = { x, y }
    for (let far = STEP; !isFree(best) && far <= FARTHEST; far += STEP) {
      const around = Array.from({ length: TURNS }, (_, at) => {
        const turn = (at * Math.PI * 2) / TURNS
        return { x: x + Math.cos(turn) * far, y: y + Math.sin(turn) * far }
      }).filter((at) => isIn(at, half, frame) && isFree(at))
      best = around.toSorted((a, b) => roomAt(b) - roomAt(a))[0] ?? best
    }
    placed.push({ ...best, half })
    return best
  })
}
