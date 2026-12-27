import { useEffect, useState } from 'react'
import type { Bounds, Camera, Size } from '../tree/tree-camera'
import type { TreePoint } from '../tree/tree-scene'

const NEAREST = 0.3
const FARTHEST = 0.1
/** Beside a notice little is left, and from too far no point could be told from another. */
const FARTHEST_BESIDE = 0.2
/** Around the numbered points, so that none sits where the drawing fades. */
const EDGE = 56
const EDGE_BESIDE = 28
/** Room to look past the end of the tree, or a point there would go back under the notice. */
const PAST_THE_END = 4000

/** The buttons in the corners of the map, with the space around them. */
const TOOLS = 64

/** From the top of the map, or a number would lean on the words above it. */
export const UNDER_THE_WORDS = 18

/** Less than this is not a place to put a point in. */
const LEAST_SEEN = 140
/** Half of a point, and a little under it. */
const UNDER_THE_POINT = 24

/** A part of the map, in its own pixels. */
export type Part = {
  readonly left: number
  readonly top: number
  readonly right: number
  readonly bottom: number
}

const narrowest = ({ left, top, right, bottom }: Part): number =>
  Math.min(right - left, bottom - top)
const middleOf = ({ left, top, right, bottom }: Part): { x: number; y: number } => ({
  x: (left + right) / 2,
  y: (top + bottom) / 2
})

/** The larger of what is left beside the notice and under it. */
export function besideOf(seen: Part, notice: Part): Part {
  const right = { ...seen, left: Math.max(seen.left, notice.right) }
  const under = { ...seen, top: Math.max(seen.top, notice.bottom) }
  return narrowest(right) > narrowest(under) ? right : under
}

/** What a low window shows of the map before the person scrolls, `end` being where it cuts it. */
export function seenOf({ width, height }: Size, end: number): Part {
  const bottom = Math.min(height - TOOLS, end >= LEAST_SEEN ? end : Infinity)
  return { left: 0, top: 0, right: width, bottom }
}

/** The middle of the map, where the next point goes by itself, is past what is seen. */
export const isMiddleCut = ({ height }: Size, seen: Part): boolean =>
  seen.bottom < height / 2 + UNDER_THE_POINT

/** The first of them in the middle of what is free, as near as the others allow. */
export function around(
  points: readonly Pick<TreePoint, 'x' | 'y'>[],
  size: Size,
  free: Part | null
): Camera | null {
  const [first] = points
  if (!first) {
    return null
  }
  const at = free ? middleOf(free) : { x: size.width / 2, y: size.height / 2 }
  const wide = Math.max(...points.map(({ x }) => Math.abs(x - first.x)))
  const above = Math.max(...points.map(({ y }) => first.y - y))
  const below = Math.max(...points.map(({ y }) => y - first.y))
  const room = free
    ? { width: free.right - free.left, height: free.bottom - free.top }
    : { width: size.width, height: size.height }
  const edge = free ? EDGE_BESIDE : EDGE
  // What is free already ends above the buttons.
  const underEdge = free ? edge : TOOLS + EDGE_BESIDE
  const reach = (from: number, all: number, apart = edge): number =>
    from === 0 ? NEAREST : Math.max(1, all / 2 - apart) / from
  const scale = Math.max(
    free ? FARTHEST_BESIDE : FARTHEST,
    Math.min(
      NEAREST,
      reach(wide, room.width),
      reach(above, room.height),
      reach(below, room.height, underEdge)
    )
  )
  return {
    x: first.x + (size.width / 2 - at.x) / scale,
    y: first.y + (size.height / 2 - at.y) / scale,
    scale
  }
}

/** Of points that are to be seen all at once, none before the others. */
export function middleOfAll(points: readonly Pick<TreePoint, 'x' | 'y'>[]): {
  readonly x: number
  readonly y: number
} {
  const [xs, ys] = [points.map(({ x }) => x), points.map(({ y }) => y)]
  return {
    x: (Math.min(...xs) + Math.max(...xs)) / 2,
    y: (Math.min(...ys) + Math.max(...ys)) / 2
  }
}

export const boundsBeside = (all: Bounds): Bounds => ({
  ...all,
  minX: all.minX - PAST_THE_END,
  minY: all.minY - PAST_THE_END,
  maxX: all.maxX + PAST_THE_END,
  maxY: all.maxY + PAST_THE_END
})

const MOVED = 1
const isSame = (one: Part | null, other: Part | null): boolean =>
  one === other ||
  (one !== null &&
    other !== null &&
    (['left', 'top', 'right', 'bottom'] as const).every(
      (side) => Math.abs(one[side] - other[side]) < MOVED
    ))

/** Where on the map the next point can be seen, or null while its middle will do. */
export function useUncovered(
  map: React.RefObject<HTMLElement | null>,
  notice: HTMLElement | null
): Part | null {
  const [free, setFree] = useState<Part | null>(null)
  useEffect(() => {
    const place = map.current
    if (!place) {
      return
    }
    const measure = (): void => {
      const whole = place.getBoundingClientRect()
      const room = place.closest('.pl-room')
      const end = room
        ? room.getBoundingClientRect().bottom - room.scrollTop - whole.top
        : whole.height
      const seen = seenOf(whole, end)
      const over = notice?.getBoundingClientRect()
      const next = over
        ? besideOf(seen, {
            left: over.left - whole.left,
            top: over.top - whole.top,
            right: over.right - whole.left,
            bottom: over.bottom - whole.top
          })
        : isMiddleCut(whole, seen)
          ? seen
          : null
      setFree((before) => (isSame(before, next) ? before : next))
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(place)
    if (notice) {
      observer.observe(notice)
    }
    return () => observer.disconnect()
  }, [map, notice])
  return free
}
