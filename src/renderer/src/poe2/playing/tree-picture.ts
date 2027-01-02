import { drawLight } from '../tree/draw-light'
import { drawMarks, drawNextPoint, drawTree, type TreeMarks } from '../tree/draw-tree'
import type { Camera, Size } from '../tree/tree-camera'
import { Making, type Copy, type Seen } from './tree-copy'

/** Beyond this the copy is too soft, or too small, even on the way. */
const MOST_ZOOM = 3
/** Once nobody asks to go elsewhere for this long, the tree is drawn again, sharp: where the map is
 *  going to stop, so that it is ready when it does. */
const STOPPED_MS = 70
const ART_QUIET_MS = 300
const MOST_HELD_MS = 800
/** The whole tree is drawn just large enough for its points to have their icons, not dots. */
const WHOLE_SCALE = 0.078

function join(copy: Copy): HTMLCanvasElement {
  const context = copy.isJoined ? null : copy.light.getContext('2d')
  if (context) {
    context.setTransform(1, 0, 0, 1, 0, 0)
    context.drawImage(copy.canvas, 0, 0)
    copy.isJoined = true
  }
  return copy.light
}

/** The end of a way is worked out before it is walked, and comes out a hair apart. */
const isSameView = (a: Seen, b: Pick<Seen, 'camera' | 'size'>): boolean =>
  a.size === b.size &&
  Math.abs(a.camera.scale / b.camera.scale - 1) < 1e-5 &&
  Math.hypot(a.camera.x - b.camera.x, a.camera.y - b.camera.y) * b.camera.scale < 0.02

function wholeOf(seen: Seen): Seen {
  const { minX, minY, maxX, maxY } = seen.scene.all
  const side = Math.ceil(Math.max(maxX - minX, maxY - minY) * WHOLE_SCALE)
  const size: Size = { width: side, height: side }
  return {
    ...seen,
    size,
    camera: { x: (minX + maxX) / 2, y: (minY + maxY) / 2, scale: WHOLE_SCALE }
  }
}

const isOf = (a: Seen, b: Seen): boolean => a.scene === b.scene && a.art === b.art

const isSameTree = ({ all: a }: Seen['scene'], { all: b }: Seen['scene']): boolean =>
  a.minX === b.minX && a.minY === b.minY && a.maxX === b.maxX && a.maxY === b.maxY

type Place = readonly [x: number, y: number, width: number, height: number]

/** Where a copy belongs when the tree is seen from another place. */
function placeOf(copy: Copy, { camera, size }: Seen): Place {
  const grown = camera.scale / copy.camera.scale
  const width = copy.size.width * grown
  const height = copy.size.height * grown
  const x = (copy.camera.x - camera.x) * camera.scale + (size.width - width) / 2
  const y = (copy.camera.y - camera.y) * camera.scale + (size.height - height) / 2
  return [x, y, width, height]
}

/** The tree of Playing fills the window, too much to draw at each frame: on the move the last
 *  drawing is put elsewhere, larger or smaller, over one of the whole tree. The next point and its
 *  light are drawn every time, for they do not grow with the tree. */
export class TreePicture {
  private near: Copy | null = null
  /** Of where the map will stop, until it is there. */
  private ready: Copy | null = null
  private whole: Copy | null = null
  private making: { of: 'near' | 'ready'; work: Making } | null = null
  private makingWhole: Making | null = null
  /** The canvases of the last `near`, for the next one. */
  private spare: Copy | null = null
  private end: Seen | null = null
  private askedAt = -Infinity
  private artAt = -Infinity
  private shownAt = performance.now()
  private waiting = 0

  /** `keepsWhole`: false where the memory counts more than the edges while the map moves. */
  constructor(private readonly keepsWhole = true) {}

  /** `end`: where the map is going to stop. `again` asks for another frame, while there is more to
   *  draw. */
  draw(
    context: CanvasRenderingContext2D,
    seen: Seen,
    end: Camera,
    marks: TreeMarks,
    again: () => void
  ): void {
    const { scene, camera, size } = seen
    clearTimeout(this.waiting)
    const last: Seen = { ...seen, camera: end }
    if (this.end && !isSameView(this.end, last)) {
      this.askedAt = performance.now()
    }
    if (this.end?.art !== last.art) {
      this.artAt = performance.now()
    }
    this.end = last
    if (marks.light) {
      drawTree(context, scene, camera, size, marks)
      return
    }
    if (this.near?.scene !== scene) {
      // Another tree cannot wait: it answers what the person has just done.
      this.making = null
      this.ready = null
      this.near = new Making(seen, this.near).goToEnd()
    }
    this.goOn(last, again)
    if (this.ready && isSameView(this.ready, seen)) {
      this.spare = this.near
      this.near = this.ready
      this.ready = null
      this.shownAt = performance.now()
    }
    this.compose(context, seen, marks, this.near)
  }

  /** What is still to be drawn: a little of it now, or the wait until nobody asks for more. What is
   *  looked at goes before the whole tree. */
  private goOn(end: Seen, again: () => void): void {
    this.leaveOld(end)
    this.making ??= this.nextToMake(end)
    this.makingWhole ??= this.making ? null : this.wholeToMake(end)
    const isSharp = this.isSharp(end)
    if (this.making) {
      const { of, work } = this.making
      const made = work.go(end.art, this.isStill(), this.isWaitingArt(end))
      if (made) {
        this.making = null
        if (of === 'near') {
          this.spare = this.near
        }
        this[of] = made
      }
      again()
    } else if (this.makingWhole) {
      const made = this.makingWhole.go(end.art, this.isStill())
      if (made) {
        this.whole = made
        this.makingWhole = null
      }
      again()
    } else if (!isSharp || !this.isWholeNew(end)) {
      const now = performance.now()
      const left = STOPPED_MS - (now - this.askedAt)
      const quiet = isSharp ? ART_QUIET_MS - (now - this.artAt) : 0
      this.waiting = window.setTimeout(again, Math.max(left, quiet, 0))
    }
  }

  /** What was for a place where the map no longer stops. */
  private leaveOld(end: Seen): void {
    const { making, makingWhole, ready } = this
    if (makingWhole && !isOf(makingWhole.seen, end)) {
      this.makingWhole = null
    }
    if (making && making.work.seen.scene !== end.scene) {
      this.making = null
    } else if (making?.of === 'ready' && !isSameView(making.work.seen, end)) {
      this.spare = making.work.copy()
      this.making = null
    }
    if (ready && !isSameView(ready, end)) {
      this.spare = ready
      this.ready = null
    }
  }

  private isStill(): boolean {
    return performance.now() - this.askedAt >= STOPPED_MS
  }

  private isSharp(end: Seen): boolean {
    return [this.near, this.ready].some((copy) => copy !== null && this.isInPlace(copy, end))
  }

  /** The same place is on the screen, without the last drawings of the game. */
  private isOld(end: Seen): boolean {
    const { near } = this
    return near !== null && this.isInPlace(near, end) && !near.work.isOfArt(end.art)
  }

  /** They come one after the other: together they come in at once, unless they take long. */
  private isWaitingArt(end: Seen): boolean {
    return this.isOld(end) && performance.now() - this.shownAt < MOST_HELD_MS
  }

  private isInPlace(copy: Copy, end: Seen): boolean {
    return isSameView(copy, end) && !copy.isJoined
  }

  private nextToMake(end: Seen): TreePicture['making'] {
    const { near } = this
    const isStill = this.isStill()
    const zoomed = near ? end.camera.scale / near.camera.scale : 1
    const isFar = zoomed > MOST_ZOOM || zoomed < 1 / MOST_ZOOM
    if ((isFar && !isStill) || (isStill && (!this.isSharp(end) || this.isOld(end)))) {
      const spare = this.ready ?? this.spare
      this.spare = null
      this.ready = null
      return { of: isStill ? 'ready' : 'near', work: new Making(end, spare) }
    }
    return null
  }

  private isWholeNew(end: Seen): boolean {
    return !this.keepsWhole || (this.whole !== null && isOf(this.whole, end))
  }

  /** The drawings of the game come one after the other, and it asks for all of them: it waits until
   *  they stop coming, unless there is none and the map is already moving. */
  private wholeToMake(end: Seen): Making | null {
    if (!this.keepsWhole) {
      return null
    }
    const now = performance.now()
    const isStill = this.isStill()
    const isQuiet = now - this.artAt >= ART_QUIET_MS
    const isWanted = isStill ? isQuiet && !this.isWholeNew(end) : this.whole?.scene !== end.scene
    return isWanted ? new Making(wholeOf(end), null, true) : null
  }

  private compose(
    context: CanvasRenderingContext2D,
    seen: Seen,
    marks: TreeMarks,
    near: Copy
  ): void {
    const { scene, camera, size } = seen
    const { next } = marks
    const density = window.devicePixelRatio || 1
    context.setTransform(density, 0, 0, density, 0, 0)
    context.clearRect(0, 0, size.width, size.height)
    // Drawing again at the same place does not blur; the light and the icons do as in `drawTree`.
    context.imageSmoothingQuality = 'medium'
    const nextOnly = { camera, size, next }
    if (isSameView(near, seen) && !near.isJoined) {
      context.drawImage(near.light, 0, 0, size.width, size.height)
      drawLight(context, { ...scene, marked: [] }, nextOnly)
      context.drawImage(near.canvas, 0, 0, size.width, size.height)
    } else {
      this.putCopies(context, near, seen)
      context.globalCompositeOperation = 'destination-over'
      drawLight(context, { ...scene, marked: [] }, nextOnly)
      context.globalCompositeOperation = 'source-over'
    }
    if (next) {
      drawNextPoint(context, next, camera, size)
    }
    drawMarks(context, marks, camera, size)
  }

  private putCopies(context: CanvasRenderingContext2D, near: Copy, seen: Seen): void {
    const at = placeOf(near, seen)
    const [x, y, width, height] = at
    const { whole } = this
    const { size } = seen
    const isAll = x <= 0 && y <= 0 && x + width >= size.width && y + height >= size.height
    // One of before the last point is better than nothing, until the new one is ready.
    if (!isAll && whole && isSameTree(whole.scene, seen.scene)) {
      context.drawImage(join(whole), ...placeOf(whole, seen))
      context.clearRect(...at)
    }
    context.drawImage(join(near), ...at)
  }

  /** The scale of the drawing that goes along while the map moves. */
  get scale(): number | undefined {
    return this.near?.camera.scale
  }

  stop(): void {
    clearTimeout(this.waiting)
    const { near, ready, whole, spare, making, makingWhole } = this
    for (const copy of [near, ready, whole, spare]) {
      copy?.work.letGo()
    }
    making?.work.letGo()
    makingWhole?.letGo()
    this.near = this.ready = this.whole = this.spare = null
    this.making = this.makingWhole = this.end = null
  }
}
