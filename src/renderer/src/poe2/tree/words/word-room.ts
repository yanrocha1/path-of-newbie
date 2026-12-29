import type { Free } from '../../map-room/use-free'
import { arcOf, stateOf } from '../scene-cells'
import type { Camera, Size } from '../tree-camera'
import type { TreeLine, TreePoint } from '../tree-scene'

/** On the screen, around its middle. */
export type WordBox = { x: number; y: number; halfWide: number; halfTall: number }
/** How much of the person's own tree is under a box, how much of the rest, and of their
 *  points alone. */
export type Under = { own: number; rest: number; points: number }

export type WordView = {
  scene: { readonly points: readonly TreePoint[]; readonly lines: readonly TreeLine[] }
  camera: Camera
  size: Size
  /** What the app covers of the map, for the words to stay out of it. */
  over: Free
  /** How far each point goes from its middle as it is drawn, in pixels. */
  reachOf: (point: TreePoint, view: { camera: Camera; size: Size }) => number
}

const CELL = 4
const FULL_TURN = Math.PI * 2
const AROUND_TITLE = 10

export const toScreen = ({ camera, size }: WordView, { x, y }: { x: number; y: number }) => ({
  x: (x - camera.x) * camera.scale + size.width / 2,
  y: (y - camera.y) * camera.scale + size.height / 2
})

/** In what nothing of the app covers. */
export function isInside(box: WordBox, { size, over }: WordView): boolean {
  const seen = over?.free ?? { left: 0, top: 0, right: size.width, bottom: size.height }
  const words = over?.words
  const [left, right] = [box.x - box.halfWide, box.x + box.halfWide]
  const [top, bottom] = [box.y - box.halfTall, box.y + box.halfTall]
  return (
    left >= seen.left &&
    right <= seen.right &&
    top >= seen.top &&
    bottom <= seen.bottom &&
    !(words && left < words.right + AROUND_TITLE && top < words.bottom + AROUND_TITLE)
  )
}

/** Sums from the corner, so that any box is counted with four reads. */
function summed(cells: Uint8Array, wide: number, tall: number): Uint32Array {
  const sums = new Uint32Array((wide + 1) * (tall + 1))
  for (let y = 0; y < tall; y += 1) {
    let row = 0
    for (let x = 0; x < wide; x += 1) {
      row += cells[y * wide + x]!
      sums[(y + 1) * (wide + 1) + x + 1] = sums[y * (wide + 1) + x + 1]! + row
    }
  }
  return sums
}

/** Where on the screen there is no point, no line and nothing of the app. */
export class WordRoom {
  readonly seen: { left: number; top: number; right: number; bottom: number }
  private readonly wide: number
  private readonly tall: number
  private readonly own: Uint32Array
  private readonly rest: Uint32Array
  private readonly points: Uint32Array
  private readonly taken: WordBox[] = []

  constructor(private readonly view: WordView) {
    const { scene, camera, size, over } = view
    this.seen = over?.free ?? { left: 0, top: 0, right: size.width, bottom: size.height }
    this.wide = Math.ceil(size.width / CELL)
    this.tall = Math.ceil(size.height / CELL)
    const own = new Uint8Array(this.wide * this.tall)
    const rest = new Uint8Array(this.wide * this.tall)
    const points = new Uint8Array(this.wide * this.tall)
    for (const point of scene.points) {
      const isOwn = stateOf(point) !== 'off'
      const at = toScreen(view, point)
      const reach = view.reachOf(point, view)
      this.disc(isOwn ? own : rest, at, reach)
      if (isOwn) {
        this.disc(points, at, reach)
      }
    }
    for (const line of scene.lines) {
      const isOwn = stateOf(line.from) !== 'off' && stateOf(line.to) !== 'off'
      const [from, to] = [toScreen(view, line.from), toScreen(view, line.to)]
      const arc = arcOf(line)
      const cells = isOwn ? own : rest
      const steps = Math.ceil((Math.hypot(to.x - from.x, to.y - from.y) * 1.3) / CELL)
      if (!this.mayBeSeen(from, to, arc ? arc.radius * camera.scale : 0)) {
        continue
      }
      const turn = arc ? ((arc.end - arc.start + FULL_TURN * 1.5) % FULL_TURN) - Math.PI : 0
      for (let step = 0; step <= steps; step += 1) {
        const part = steps === 0 ? 0 : step / steps
        const angle = arc ? arc.start + turn * part : 0
        this.mark(
          cells,
          arc
            ? toScreen(view, {
                x: arc.x + Math.cos(angle) * arc.radius,
                y: arc.y + Math.sin(angle) * arc.radius
              })
            : { x: from.x + (to.x - from.x) * part, y: from.y + (to.y - from.y) * part }
        )
      }
    }
    this.own = summed(own, this.wide, this.tall)
    this.rest = summed(rest, this.wide, this.tall)
    this.points = summed(points, this.wide, this.tall)
  }

  take(box: WordBox): void {
    this.taken.push(box)
  }

  /** Null where it cannot be at all: out of sight, over the title or over other words. */
  under(box: WordBox, apart = 6): Under | null {
    const [left, right] = [box.x - box.halfWide, box.x + box.halfWide]
    const [top, bottom] = [box.y - box.halfTall, box.y + box.halfTall]
    const isOut =
      !isInside(box, this.view) ||
      this.taken.some(
        (one) =>
          Math.abs(box.x - one.x) < box.halfWide + one.halfWide + apart &&
          Math.abs(box.y - one.y) < box.halfTall + one.halfTall + apart
      )
    if (isOut) {
      return null
    }
    const [x1, x2] = [Math.floor(left / CELL), Math.min(this.wide, Math.ceil(right / CELL))]
    const [y1, y2] = [Math.floor(top / CELL), Math.min(this.tall, Math.ceil(bottom / CELL))]
    const count = (sums: Uint32Array): number => {
      const at = (x: number, y: number): number => sums[y * (this.wide + 1) + x]!
      return at(x2, y2) - at(x1, y2) - at(x2, y1) + at(x1, y1)
    }
    return { own: count(this.own), rest: count(this.rest), points: count(this.points) }
  }

  private mayBeSeen(
    from: { x: number; y: number },
    to: { x: number; y: number },
    past: number
  ): boolean {
    const { width, height } = this.view.size
    return (
      Math.max(from.x, to.x) + past > 0 &&
      Math.max(from.y, to.y) + past > 0 &&
      Math.min(from.x, to.x) - past < width &&
      Math.min(from.y, to.y) - past < height
    )
  }

  private mark(cells: Uint8Array, { x, y }: { x: number; y: number }): void {
    const [atX, atY] = [Math.floor(x / CELL), Math.floor(y / CELL)]
    if (atX >= 0 && atY >= 0 && atX < this.wide && atY < this.tall) {
      cells[atY * this.wide + atX] = 1
    }
  }

  private disc(cells: Uint8Array, { x, y }: { x: number; y: number }, reach: number): void {
    for (let atY = Math.floor((y - reach) / CELL); atY * CELL <= y + reach; atY += 1) {
      for (let atX = Math.floor((x - reach) / CELL); atX * CELL <= x + reach; atX += 1) {
        const middle = { x: (atX + 0.5) * CELL, y: (atY + 0.5) * CELL }
        if (Math.hypot(middle.x - x, middle.y - y) <= reach + CELL / 2) {
          this.mark(cells, middle)
        }
      }
    }
  }
}
