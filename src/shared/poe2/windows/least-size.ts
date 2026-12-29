/** The smallest screen every part of the app was made and proven for, at 100%. */
export const LEAST_SCREEN = { width: 1093, height: 614 } as const

type Size = { width: number; height: number }
type Rect = Size & { x: number; y: number }

/** What Windows leaves of a snapped window past the edge: its border cannot be seen. */
const BORDER = 16

/** `factor`: how much the whole app was enlarged. `frame`: what the window has around the page.
 *  A small monitor wins: there the page scrolls. */
export function leastWindow(factor: number, area: Size, frame: Size): Size {
  const least = (page: number, around: number, room: number): number =>
    Math.min(Math.ceil(page * factor) + Math.max(0, around), room)
  return {
    width: least(LEAST_SCREEN.width, frame.width, area.width),
    height: least(LEAST_SCREEN.height, frame.height, area.height)
  }
}

/** The window no smaller than that and no larger than its monitor. It is moved when it changes size,
 *  or when `whole` asks for all of it on the monitor. */
export function fitWindow(now: Rect, least: Size, area: Rect, whole = false): Rect {
  const past = (from: number, size: number, start: number, room: number): boolean =>
    from < start - BORDER || from + size > start + room + BORDER
  const size = (is: number, min: number, room: number): number =>
    is < min ? min : is > room + 2 * BORDER ? room : is
  const width = size(now.width, least.width, area.width)
  const height = size(now.height, least.height, area.height)
  const isOut = past(now.x, width, area.x, area.width) || past(now.y, height, area.y, area.height)
  if (!isOut || (!whole && width === now.width && height === now.height)) {
    return { x: now.x, y: now.y, width, height }
  }
  const into = (from: number, is: number, start: number, room: number): number =>
    Math.max(start, Math.min(from, start + room - is))
  return {
    x: into(now.x, width, area.x, area.width),
    y: into(now.y, height, area.y, area.height),
    width,
    height
  }
}
