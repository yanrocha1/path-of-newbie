import type { Camera, Size } from '../tree/tree-camera'
import type { TreeScene } from '../tree/tree-scene'
import type { Part, Room } from './uncovered'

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

const STEP = 16
/** Farther than this from every point of its set, nobody can tell whose name it is. */
const FAR = 110

/** The free place nearest to where the name should be. */
function nearestFree(props: {
  from: Box
  seen: Part
  isFree: (box: Box) => boolean
}): Box | undefined {
  const { from, seen, isFree } = props
  let best: Box | undefined
  let least = Infinity
  for (let y = seen.top + GAP; y <= seen.bottom - from.height - GAP; y += STEP) {
    for (let x = seen.left + GAP; x <= seen.right - from.width - GAP; x += STEP) {
      const far = Math.hypot(x - from.x, y - from.y)
      const box = { ...from, x, y }
      if (far < least && isFree(box)) {
        best = box
        least = far
      }
    }
  }
  return best
}

const isIn = ({ x, y }: Box, { left, top, right, bottom }: Part): boolean =>
  x + HALF > left && x + HALF < right && y + HALF > top && y + HALF < bottom

const apartOf = (one: Box, other: Box): number =>
  Math.hypot(
    Math.max(one.x - other.x - other.width, other.x - one.x - one.width, 0),
    Math.max(one.y - other.y - other.height, other.y - one.y - one.height, 0)
  )

/** Where a name can be told to be of these points: the first is the best. */
function placesBy(own: readonly Box[], { width, height }: Size, part: Part): Box[] {
  const xs = own.map(({ x }) => x + HALF)
  const ys = own.map(({ y }) => y + HALF)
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
    : [{ x: part.left, y: part.bottom }]
  return wanted.map(({ x, y }) => ({
    x: Math.max(part.left + GAP, Math.min(x, part.right - width - GAP)),
    y: Math.max(part.top + GAP, Math.min(y, part.bottom - height - GAP)),
    width,
    height
  }))
}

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
  const spots = points.map(({ x, y }): Box => ({
    x: (x - now.x) * now.scale + size.width / 2 - HALF,
    y: (y - now.y) * now.scale + size.height / 2 - HALF,
    width: HALF * 2,
    height: HALF * 2
  }))
  const over = [room.words, room.tools, room.pieces, room.painting].flatMap((part): Box[] =>
    part
      ? [
          {
            x: part.left,
            y: part.top,
            width: part.right - part.left,
            height: part.bottom - part.top
          }
        ]
      : []
  )
  // Over the pieces and beside the painting the map is in sight too.
  const open: Part = room.pieces ? { ...seen, right: size.width } : seen
  const covered = [room.pieces, room.words, room.painting].filter((part) => part !== null)
  const names = [...key.querySelectorAll<HTMLElement>(':scope > :is(button, span)')]
  names.forEach((name, at) => {
    const own = spots.filter((_, of) => points[of]!.set === at + 1 || points[of]!.set === 'both')
    const [width, height] = [name.offsetWidth, name.offsetHeight]
    const isFree = (box: Box): boolean =>
      ![...spots, ...placed, ...over].some((one) => touches(one, box))
    const inside = placesBy(own, { width, height }, seen)
    let box =
      inside.find(isFree) ?? nearestFree({ from: inside[0]!, seen, isFree }) ?? inside.at(-1)!
    // Points under the numbers or the pieces pull the name to where nobody sees them.
    const inSight = own.filter((one) => isIn(one, open) && !covered.some((part) => isIn(one, part)))
    if (inSight.length > 0 && !inSight.some((one) => apartOf(one, box) < FAR)) {
      box = placesBy(inSight, { width, height }, open).find(isFree) ?? box
    }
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
