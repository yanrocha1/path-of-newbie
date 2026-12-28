import type { Camera, Size } from '../tree/tree-camera'
import type { TreeScene } from '../tree/tree-scene'
import type { Room } from './uncovered'

const GAP = 14
/** Between the name of one set and what is pressed around it. */
const APART = 8
/** Half of a point with the shape of its set around it. */
const HALF = 13

type Box = { x: number; y: number; width: number; height: number }

const touches = (one: Box, other: Box): boolean =>
  one.x < other.x + other.width + APART &&
  one.x + one.width + APART > other.x &&
  one.y < other.y + other.height + APART &&
  one.y + one.height + APART > other.y

/** Under the points of each set its name, or at the edge nearest to them while they are not in
 *  sight. Straight on the page, as the numbers of the map. */
export function placeSetNames(
  key: HTMLElement | null,
  scene: TreeScene,
  { now, size, room }: { now: Camera; size: Size; room: Room }
): void {
  if (!key) {
    return
  }
  const seen = room.seen ?? { left: 0, top: 0, right: size.width, bottom: size.height }
  const points = [...scene.marked, ...scene.planned]
  const placed: Box[] = []
  const words = room.words && {
    x: room.words.left,
    y: room.words.top,
    width: room.words.right - room.words.left,
    height: room.words.bottom - room.words.top
  }
  const names = [...key.querySelectorAll<HTMLElement>(':scope > :is(button, span)')]
  names.forEach((name, at) => {
    const own = points.filter(({ set }) => set === at + 1 || set === 'both')
    const xs = own.map(({ x }) => (x - now.x) * now.scale + size.width / 2)
    const ys = own.map(({ y }) => (y - now.y) * now.scale + size.height / 2)
    const [width, height] = [name.offsetWidth, name.offsetHeight]
    const spots = xs.map((x, one) => ({
      x: x - HALF,
      y: ys[one]! - HALF,
      width: HALF * 2,
      height: HALF * 2
    }))
    const [left, right] = [Math.min(...xs), Math.max(...xs)]
    const [top, bottom] = [Math.min(...ys), Math.max(...ys)]
    const middle = (left + right) / 2 - width * 0.35
    const wanted = own.length
      ? [
          { x: middle, y: bottom + GAP * 1.5 },
          { x: right + GAP * 2, y: bottom - height },
          { x: middle, y: top - height - GAP * 1.5 },
          { x: left - width - GAP * 2, y: bottom - height },
          { x: middle, y: bottom + GAP * 1.5 }
        ]
      : [{ x: seen.left, y: seen.bottom }]
    const inside = wanted.map(({ x, y }): Box => ({
      x: Math.max(seen.left + GAP, Math.min(x, seen.right - width - GAP)),
      y: Math.max(seen.top + GAP, Math.min(y, seen.bottom - height - GAP)),
      width,
      height
    }))
    const isFree = (box: Box): boolean =>
      ![...spots, ...placed, ...(words ? [words] : [])].some((one) => touches(one, box))
    const box = inside.find(isFree) ?? inside.at(-1)!
    placed.push(box)
    name.style.transform = `translate(${Math.round(box.x)}px, ${Math.round(box.y)}px)`
  })
  const form = key.querySelector<HTMLElement>('.set-room')
  const at = names.findIndex((name) => name.getAttribute('aria-expanded') === 'true')
  const by = placed[at]
  if (form && by) {
    const above = by.y - form.offsetHeight - APART
    const y = above > seen.top ? above : by.y + by.height + APART
    const x = Math.max(seen.left + GAP, Math.min(by.x, seen.right - form.offsetWidth - GAP))
    form.style.transform = `translate(${Math.round(x)}px, ${Math.round(Math.min(y, size.height - form.offsetHeight - GAP))}px)`
  }
}
