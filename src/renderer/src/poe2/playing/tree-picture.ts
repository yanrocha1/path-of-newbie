import { drawLight } from '../tree/draw-light'
import { drawMarks, drawNextPoint, drawTree, type TreeMarks } from '../tree/draw-tree'
import { fit, type Camera, type Size } from '../tree/tree-camera'
import type { TreeScene } from '../tree/tree-scene'

type Seen = {
  readonly scene: TreeScene
  readonly camera: Camera
  readonly size: Size
  /** Which of the game's drawings had arrived. */
  readonly art: number
}
type Copy = Seen & {
  readonly canvas: HTMLCanvasElement
  /** The light of the sets, apart: that of the next point goes between it and the tree. */
  readonly light: HTMLCanvasElement
  /** The tree went over that light: on the move there is time for one picture, not for two. */
  isJoined: boolean
}

/** Beyond this the copy is too soft, or too small, even on the way. */
const MOST_ZOOM = 3
/** With nothing moving for this long, the tree is drawn again, sharp. */
const STOPPED_MS = 120
const WHOLE: Size = { width: 1600, height: 1600 }
const NO_MARKS: TreeMarks = { chosen: null, under: null, isUnlit: true }
/** The tree is drawn in strips, one at each frame, so that no frame waits for all of it. */
const STRIPS = 18
const STRIPS_A_FRAME = 1

const pixelsOf = (side: number): number => Math.round(side * (window.devicePixelRatio || 1))

function sized(old: HTMLCanvasElement | undefined, width: number, height: number) {
  const canvas = old ?? document.createElement('canvas')
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width
    canvas.height = height
  }
  return canvas
}

/** A copy on its way, apart from the one on the screen. */
class Making {
  private readonly canvas: HTMLCanvasElement
  private readonly light: HTMLCanvasElement
  private readonly strip = document.createElement('canvas')
  private done = 0

  constructor(
    readonly seen: Seen,
    spare: Copy | null
  ) {
    const [width, height] = [pixelsOf(seen.size.width), pixelsOf(seen.size.height)]
    this.canvas = sized(spare?.canvas, width, height)
    this.light = sized(spare?.light, width, height)
  }

  /** The copy, once the last strip is in it. */
  go(strips: number): Copy | null {
    for (let count = 0; count < strips && this.done < STRIPS; count += 1) {
      this.drawStrip(this.done)
      this.done += 1
    }
    const { seen, canvas, light } = this
    return this.done < STRIPS ? null : { ...seen, canvas, light, isJoined: false }
  }

  private drawStrip(at: number): void {
    const { seen, canvas, light, strip } = this
    const { camera, size } = seen
    const density = window.devicePixelRatio || 1
    // In whole pixels, or a line would show between two of them.
    const top = Math.round((canvas.height * at) / STRIPS)
    const tall = Math.round((canvas.height * (at + 1)) / STRIPS) - top
    sized(strip, canvas.width, tall)
    const pen = strip.getContext('2d')
    if (!pen || tall === 0) {
      return
    }
    const part: Size = { width: size.width, height: tall / density }
    const middle = (top + tall / 2) / density - size.height / 2
    const from: Camera = { ...camera, y: camera.y + middle / camera.scale }
    const keep = (into: HTMLCanvasElement): void => {
      const context = into.getContext('2d')
      context?.setTransform(1, 0, 0, 1, 0, 0)
      context?.clearRect(0, top, into.width, tall)
      context?.drawImage(strip, 0, top)
    }
    drawTree(pen, seen.scene, from, part, NO_MARKS)
    keep(canvas)
    pen.setTransform(density, 0, 0, density, 0, 0)
    pen.clearRect(0, 0, part.width, part.height)
    pen.imageSmoothingQuality = 'medium'
    drawLight(pen, seen.scene, { camera: from, size: part })
    keep(light)
  }
}

function join(copy: Copy): HTMLCanvasElement {
  const context = copy.isJoined ? null : copy.light.getContext('2d')
  if (context) {
    context.setTransform(1, 0, 0, 1, 0, 0)
    context.drawImage(copy.canvas, 0, 0)
    copy.isJoined = true
  }
  return copy.light
}

const isSameView = (a: Seen, b: Seen): boolean =>
  a.camera.x === b.camera.x &&
  a.camera.y === b.camera.y &&
  a.camera.scale === b.camera.scale &&
  a.size === b.size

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
  private whole: Copy | null = null
  private making: { of: 'near' | 'whole'; work: Making } | null = null
  /** The canvases of the last `near`, for the next one. */
  private spare: Copy | null = null
  private last: Seen | null = null
  private movedAt = -Infinity
  private waiting = 0

  /** `again` asks for another frame, while there is more to draw. */
  draw(context: CanvasRenderingContext2D, seen: Seen, marks: TreeMarks, again: () => void): void {
    const { scene, camera, size } = seen
    clearTimeout(this.waiting)
    if (this.last && !isSameView(this.last, seen)) {
      this.movedAt = performance.now()
    }
    this.last = seen
    if (marks.light) {
      drawTree(context, scene, camera, size, marks)
      return
    }
    if (this.near?.scene !== scene) {
      // Another tree cannot wait: it answers what the person has just done.
      this.making = null
      this.near = new Making(seen, this.near).go(STRIPS)
    }
    this.goOn(seen, again)
    if (!this.near) {
      return
    }
    this.compose(context, seen, marks, this.near)
  }

  /** What is still to be drawn: a little of it now, or the wait until nothing moves. */
  private goOn(seen: Seen, again: () => void): void {
    this.making ??= this.nextToMake(seen)
    if (this.making) {
      const { of, work } = this.making
      const made = work.seen.scene === seen.scene ? work.go(STRIPS_A_FRAME) : null
      if (made && of === 'near') {
        this.spare = this.near
        this.near = made
      } else if (made) {
        this.whole = made
      }
      if (made || work.seen.scene !== seen.scene) {
        this.making = null
      }
      again()
    } else if (!this.isSharp(seen) || this.whole?.art !== seen.art) {
      const left = STOPPED_MS - (performance.now() - this.movedAt)
      this.waiting = window.setTimeout(again, Math.max(left, 0))
    }
  }

  private isSharp(seen: Seen): boolean {
    const { near } = this
    return near !== null && isSameView(near, seen) && !near.isJoined && near.art === seen.art
  }

  private nextToMake(seen: Seen): { of: 'near' | 'whole'; work: Making } | null {
    const { near, whole } = this
    const isStill = performance.now() - this.movedAt >= STOPPED_MS
    const zoomed = near ? seen.camera.scale / near.camera.scale : 1
    const isFar = zoomed > MOST_ZOOM || zoomed < 1 / MOST_ZOOM
    if (isFar || (isStill && !this.isSharp(seen))) {
      const { spare } = this
      this.spare = null
      return { of: 'near', work: new Making(seen, spare) }
    }
    // New drawings of the game come one after the other: they wait until nothing moves.
    if (whole?.scene !== seen.scene || (isStill && whole.art !== seen.art)) {
      const camera = fit(seen.scene.all, WHOLE, 0)
      return { of: 'whole', work: new Making({ ...seen, camera, size: WHOLE }, null) }
    }
    return null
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
    if (!isAll && whole?.scene === seen.scene) {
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
  }
}
