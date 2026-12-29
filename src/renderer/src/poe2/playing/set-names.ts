import type { Camera, Size } from '../tree/tree-camera'
import type { TreePoint, TreeScene } from '../tree/tree-scene'
import type { WordBox } from '../tree/words/word-room'
import type { Part, Room } from './uncovered'

const GAP = 14
/** Between the name of one set and what is pressed around it. */
const APART = 8
/** Half of a point with the shape of its set around it, at least. */
const HALF = 13

type Box = { x: number; y: number; width: number; height: number }

const touches = (one: Box, other: Box): boolean =>
  one.x < other.x + other.width + APART &&
  one.x + one.width + APART > other.x &&
  one.y < other.y + other.height + APART &&
  one.y + one.height + APART > other.y

const STEP = 16
/** In a small window, where no wider place is left. */
const TIGHT = { edge: 2, step: 4 }
/** Farther than this from every point of its set, nobody can tell whose name it is. */
const FAR = 110

/** The free place nearest to where the name should be. */
function nearestFree(props: {
  from: Box
  seen: Part
  isFree: (box: Box) => boolean
  edge?: number
  step?: number
}): Box | undefined {
  const { from, seen, isFree, edge = GAP, step = STEP } = props
  let best: Box | undefined
  let least = Infinity
  for (let y = seen.top + edge; y <= seen.bottom - from.height - edge; y += step) {
    for (let x = seen.left + edge; x <= seen.right - from.width - edge; x += step) {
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

const middleOf = ({ x, y, width, height }: Box): { x: number; y: number } => ({
  x: x + width / 2,
  y: y + height / 2
})

function isIn(box: Box, { left, top, right, bottom }: Part): boolean {
  const { x, y } = middleOf(box)
  return x > left && x < right && y > top && y < bottom
}

const isWhole = ({ x, y, width, height }: Box, { left, top, right, bottom }: Part): boolean =>
  x >= left && y >= top && x + width <= right && y + height <= bottom

const apartOf = (one: Box, other: Box): number =>
  Math.hypot(
    Math.max(one.x - other.x - other.width, other.x - one.x - one.width, 0),
    Math.max(one.y - other.y - other.height, other.y - one.y - one.height, 0)
  )

/** Where a name can be told to be of these points: the first is the best. */
function placesBy(own: readonly Box[], { width, height }: Size, part: Part): Box[] {
  const xs = own.map((one) => middleOf(one).x)
  const ys = own.map((one) => middleOf(one).y)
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

type Kept = { dx: number; dy: number; scale: number }
type View = {
  now: Camera
  size: Size
  room: Room
  /** The one to take now, which no name covers. */
  next: TreePoint | undefined
  /** The other words of the map. */
  taken: readonly WordBox[]
  /** Half of a point as it is drawn, in pixels. */
  halfOf: (point: TreePoint) => number
  /** While the map gets closer or farther they step back, as every name. */
  away: 'here' | 'going' | 'gone'
}

/** Under the points of each set its name, or at the edge nearest to them while they are not in
 *  sight. Straight on the page, as the numbers of the map. */
export class SetNames {
  private readonly kept = new Map<number, Kept>()
  private last: Pick<View, 'taken' | 'away'> = { taken: [], away: 'here' }

  /** After the page changed, with nothing else on the map having moved. */
  again(key: HTMLElement | null, scene: TreeScene, view: Omit<View, 'taken' | 'away'>): void {
    this.place(key, scene, { ...view, ...this.last })
  }

  /** Where they can be seen. */
  place(key: HTMLElement | null, scene: TreeScene, view: View): readonly WordBox[] {
    // Its owner goes on adding words to that list.
    this.last = { taken: [...view.taken], away: view.away }
    if (!key) {
      return []
    }
    const { now, size, room, away } = view
    if (away === 'gone' && !key.querySelector(':scope > [aria-expanded=true]')) {
      return []
    }
    const seen = room.seen ?? { left: 0, top: 0, right: size.width, bottom: size.height }
    const points = [...scene.marked, ...scene.planned]
    const placed: Box[] = []
    const spots = points.map((point): Box => {
      const half = Math.max(HALF, view.halfOf(point))
      return {
        x: (point.x - now.x) * now.scale + size.width / 2 - half,
        y: (point.y - now.y) * now.scale + size.height / 2 - half,
        width: half * 2,
        height: half * 2
      }
    })
    const over = [
      ...[room.words, room.tools, room.pieces, room.painting].flatMap((part): Box[] =>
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
      ),
      ...spots.filter((_, of) => points[of]!.node.id === view.next?.node.id),
      ...view.taken.map(({ x, y, halfWide, halfTall }) => ({
        x: x - halfWide,
        y: y - halfTall,
        width: halfWide * 2,
        height: halfTall * 2
      }))
    ]
    // Over the pieces and beside the painting the map is in sight too.
    const open: Part = room.pieces ? { ...seen, right: size.width } : seen
    const covered = [room.pieces, room.words, room.painting].filter((part) => part !== null)
    const names = [...key.querySelectorAll<HTMLElement>(':scope > :is(button, span)')]
    const shown: WordBox[] = []
    names.forEach((name, at) => {
      const own = spots.filter((_, of) => points[of]!.set === at + 1 || points[of]!.set === 'both')
      const [width, height] = [name.offsetWidth, name.offsetHeight]
      const isClear = (box: Box): boolean => ![...placed, ...over].some((one) => touches(one, box))
      const isFree = (box: Box): boolean => isClear(box) && !spots.some((one) => touches(one, box))
      const isHeld = away === 'here' || name.getAttribute('aria-expanded') === 'true'
      const [first] = own.map(middleOf)
      const kept = this.kept.get(at)
      // Where it already was beside its points, or a name would jump because the map stopped.
      const old = first && kept && { x: first.x + kept.dx, y: first.y + kept.dy, width, height }
      const stays =
        old && (!isHeld || (kept.scale === now.scale && isWhole(old, seen) && isFree(old)))
      const box = stays ? old : search()
      if (first && isHeld) {
        this.kept.set(at, { dx: box.x - first.x, dy: box.y - first.y, scale: now.scale })
      }
      placed.push(box)
      name.style.transform = `translate(${Math.round(box.x)}px, ${Math.round(box.y)}px)`
      const isOut = !isHeld && !(isWhole(box, seen) && isFree(box))
      // Hidden, it would lose the keyboard.
      name.style.visibility = isOut && document.activeElement !== name ? 'hidden' : 'visible'
      if (isHeld) {
        shown.push({
          x: box.x + width / 2,
          y: box.y + height / 2,
          halfWide: width / 2,
          halfTall: height / 2
        })
      }

      function search(): Box {
        const inside = placesBy(own, { width, height }, seen)
        const best =
          inside.find(isFree) ??
          nearestFree({ from: inside[0]!, seen, isFree }) ??
          // With no room between the points: over one of them, never over what is pressed or read.
          nearestFree({ from: inside[0]!, seen, isFree: isClear }) ??
          nearestFree({ from: inside[0]!, seen, isFree: isClear, ...TIGHT }) ??
          inside.at(-1)!
        // Points under the numbers or the pieces pull the name to where nobody sees them.
        const inSight = own.filter(
          (one) => isIn(one, open) && !covered.some((part) => isIn(one, part))
        )
        const isNear = (box: Box): boolean => inSight.some((one) => apartOf(one, box) < FAR)
        if (inSight.length === 0 || isNear(best)) {
          return best
        }
        const near = placesBy(inSight, { width, height }, open)
        const from = near[0]!
        return (
          near.find(isFree) ??
          nearestFree({ from, seen: open, isFree: (box) => isNear(box) && isFree(box) }) ??
          nearestFree({ from, seen: open, isFree: (box) => isNear(box) && isClear(box) }) ??
          best
        )
      }
    })
    placeForm(key, { names, placed, seen, size })
    return shown
  }
}

function placeForm(
  key: HTMLElement,
  view: { names: readonly HTMLElement[]; placed: readonly Box[]; seen: Part; size: Size }
): void {
  const { names, placed, seen, size } = view
  const form = key.querySelector<HTMLElement>('.set-room')
  const by = placed[names.findIndex((name) => name.getAttribute('aria-expanded') === 'true')]
  if (form && by) {
    const above = by.y - form.offsetHeight - APART
    const y = above > seen.top ? above : by.y + by.height + APART
    const x = Math.max(seen.left + GAP, Math.min(by.x, seen.right - form.offsetWidth - GAP))
    form.style.transform = `translate(${Math.round(x)}px, ${Math.round(Math.min(y, size.height - form.offsetHeight - GAP))}px)`
  }
}
