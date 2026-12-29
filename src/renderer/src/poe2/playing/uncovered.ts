import { useEffect, useState } from 'react'
import type { Bounds, Camera, Part, Size } from '../tree/tree-camera'

export type { Part }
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
  free: Part | null,
  isBeside = free !== null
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
    isBeside ? FARTHEST_BESIDE : FARTHEST,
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

/** What of the map can be seen. In a wide window the words, the numbers and the pieces lie over it. */
export type Room = {
  /** Where the next point can go, or null while the middle of the map will do. */
  readonly free: Part | null
  /** Between the pieces, the numbers and the top; null where nothing lies over the map. */
  readonly seen: Part | null
  /** The title and what is under it, over that. */
  readonly words: Part | null
  /** The buttons of the map, where they stand over it. */
  readonly tools: Part | null
  /** The pieces alone: above them, over the painting, the map is in sight too. */
  readonly pieces: Part | null
  /** What tells the sets of weapons, in its corner. */
  readonly sets: Part | null
  readonly isBeside: boolean
}
const NOTHING_OVER: Room = {
  free: null,
  seen: null,
  words: null,
  tools: null,
  pieces: null,
  sets: null,
  isBeside: false
}

function overMap(whole: DOMRect, room: Element | null, what: string): Part | null {
  const found = room?.querySelector(what)
  const box = found?.getBoundingClientRect()
  const isOver =
    box &&
    box.width > 0 &&
    box.left < whole.right - MOVED &&
    box.right > whole.left + MOVED &&
    box.top < whole.bottom - MOVED &&
    box.bottom > whole.top + MOVED
  return isOver
    ? {
        left: box.left - whole.left,
        top: box.top - whole.top,
        right: box.right - whole.left,
        // In a low window the words go on past the end of their box.
        bottom: Math.max(box.bottom, box.top + (found?.scrollHeight ?? 0)) - whole.top
      }
    : null
}

/** The least that is not the edge of something pressed. */
const AROUND = 12

export function useUncovered(
  map: React.RefObject<HTMLElement | null>,
  notice: HTMLElement | null
): Room {
  const [now, setNow] = useState(NOTHING_OVER)
  useEffect(() => {
    const place = map.current
    if (!place) {
      return
    }
    const room = place.closest('.pl-room')
    const measure = (): void => {
      const whole = place.getBoundingClientRect()
      const words = overMap(whole, room, '.pl-top')
      const side = overMap(whole, room, '.pl-side')
      const numbers = overMap(whole, room, '.pl-numbers')
      const tools = overMap(whole, room, '.pl-tools')
      const sets = overMap(whole, room, '.pl-sets')
      const gear = overMap(whole, room, '.pl-gear')
      const lack = overMap(whole, room, '.pl-lack')
      const pieces = gear && { ...gear, top: Math.min(gear.top, lack?.top ?? gear.top) }
      const end = room
        ? room.getBoundingClientRect().bottom - room.scrollTop - whole.top
        : whole.height
      const all = seenOf(whole, end)
      const seen = words && {
        left: words.left - AROUND,
        top: words.top - AROUND,
        right: (side?.left ?? whole.width) - AROUND,
        bottom: (numbers?.top ?? all.bottom) - AROUND
      }
      const over = notice?.getBoundingClientRect()
      const free = over
        ? besideOf(seen ?? all, {
            left: over.left - whole.left,
            top: over.top - whole.top,
            right: over.right - whole.left,
            bottom: over.bottom - whole.top
          })
        : seen && words
          ? besideOf(seen, words)
          : isMiddleCut(whole, all)
            ? all
            : null
      const next = {
        free,
        seen,
        words,
        tools,
        pieces,
        sets,
        isBeside: over !== undefined || (!seen && free !== null)
      }
      setNow((before) =>
        isSame(before.free, free) &&
        isSame(before.seen, seen) &&
        isSame(before.words, words) &&
        isSame(before.tools, tools) &&
        isSame(before.pieces, pieces) &&
        isSame(before.sets, sets) &&
        before.isBeside === next.isBeside
          ? before
          : next
      )
    }
    measure()
    const observer = new ResizeObserver(measure)
    for (const one of [
      place,
      notice,
      ...(room?.querySelectorAll('.pl-top, .pl-top > *, .pl-side, .pl-gear, .pl-tools, .pl-sets') ??
        [])
    ]) {
      if (one) {
        observer.observe(one)
      }
    }
    return () => observer.disconnect()
  }, [map, notice])
  return now
}

/** From farther than this a point could not be told from another. */
const FARTHEST_WHOLE = 0.12
const SPREAD = 260

/** The next point and all of the sets of weapons at once, when they fit; the next one is never
 *  under the words. */
export function aroundAll(
  first: Pick<TreePoint, 'x' | 'y'> | undefined,
  others: readonly Pick<TreePoint, 'x' | 'y'>[],
  size: Size,
  { seen, words }: Room
): Camera | null {
  if (!first || !seen || others.length === 0) {
    return null
  }
  const [xs, ys] = [[first, ...others].map(({ x }) => x), [first, ...others].map(({ y }) => y)]
  const middle = middleOfAll([first, ...others])
  const scale = Math.min(
    NEAREST,
    (seen.right - seen.left) / (Math.max(...xs) - Math.min(...xs) + SPREAD),
    (seen.bottom - seen.top) / (Math.max(...ys) - Math.min(...ys) + SPREAD)
  )
  if (scale < FARTHEST_WHOLE) {
    return null
  }
  const at = middleOf(seen)
  const x = (first.x - middle.x) * scale + at.x
  let y = (first.y - middle.y) * scale + at.y
  if (words && x < words.right + EDGE && y < words.bottom + EDGE) {
    y = words.bottom + EDGE
  }
  if (y > seen.bottom - EDGE) {
    return null
  }
  return {
    x: middle.x + (size.width / 2 - at.x) / scale,
    y: first.y + (size.height / 2 - y) / scale,
    scale
  }
}

/** All the points of one set of weapons, in what is free above the marks. */
export function aroundSet(
  points: readonly Pick<TreePoint, 'x' | 'y'>[],
  size: Size,
  { free, sets }: Room
): Camera {
  const all = free ?? { left: 0, top: 0, right: size.width, bottom: size.height }
  const room = { ...all, bottom: sets ? Math.min(all.bottom, sets.top) : all.bottom }
  const [xs, ys] = [points.map(({ x }) => x), points.map(({ y }) => y)]
  const middle = middleOfAll(points)
  const at = middleOf(room)
  const fitting = (long: number, of: readonly number[]): number =>
    Math.max(1, long - EDGE) / (Math.max(...of) - Math.min(...of) + SPREAD)
  const scale = Math.max(
    FARTHEST,
    Math.min(NEAREST, fitting(room.right - room.left, xs), fitting(room.bottom - room.top, ys))
  )
  return {
    x: middle.x + (size.width / 2 - at.x) / scale,
    y: middle.y + (size.height / 2 - at.y) / scale,
    scale
  }
}
