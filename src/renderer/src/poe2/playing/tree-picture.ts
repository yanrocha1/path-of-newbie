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
const MOST_ZOOM = 4
/** With nothing moving for this long, the tree is drawn again, sharp. */
const STOPPED_MS = 120
const WHOLE: Size = { width: 1600, height: 1600 }
const NO_MARKS: TreeMarks = { chosen: null, under: null, names: false, isUnlit: true }

function draw(old: Copy | null, seen: Seen): Copy | null {
  const canvas = old?.canvas ?? document.createElement('canvas')
  const light = old?.light ?? document.createElement('canvas')
  const context = canvas.getContext('2d')
  const behind = light.getContext('2d')
  if (!context || !behind) {
    return null
  }
  const density = window.devicePixelRatio || 1
  const width = Math.round(seen.size.width * density)
  const height = Math.round(seen.size.height * density)
  for (const one of [canvas, light]) {
    if (one.width !== width || one.height !== height) {
      one.width = width
      one.height = height
    }
  }
  drawTree(context, seen.scene, seen.camera, seen.size, NO_MARKS)
  behind.setTransform(density, 0, 0, density, 0, 0)
  behind.clearRect(0, 0, seen.size.width, seen.size.height)
  behind.imageSmoothingQuality = 'medium'
  drawLight(behind, seen.scene, seen)
  return { ...seen, canvas, light, isJoined: false }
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

const isOf = (copy: Copy | null, { scene, art }: Seen): copy is Copy =>
  copy?.scene === scene && copy.art === art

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
  private isStopped = false
  private stopping = 0
  private waiting = 0

  /** `again` asks for another frame, once it stops. */
  draw(context: CanvasRenderingContext2D, seen: Seen, marks: TreeMarks, again: () => void): void {
    const { scene, camera, size } = seen
    clearTimeout(this.stopping)
    if (marks.light) {
      drawTree(context, scene, camera, size, marks)
      return
    }
    const zoomed = this.near ? camera.scale / this.near.camera.scale : 0
    const isReady =
      isOf(this.near, seen) &&
      ((isSameView(this.near, seen) && !this.near.isJoined) ||
        (!this.isStopped &&
          isOf(this.whole, seen) &&
          this.near.size === size &&
          zoomed < MOST_ZOOM &&
          zoomed > 1 / MOST_ZOOM))
    this.isStopped = false
    if (!isReady) {
      this.near = draw(this.near, seen)
      this.drawWhole(seen)
    }
    const { near, whole } = this
    if (!near) {
      return
    }
    const density = window.devicePixelRatio || 1
    context.setTransform(density, 0, 0, density, 0, 0)
    context.clearRect(0, 0, size.width, size.height)
    const { next } = marks
    // Drawing again at the same place does not blur; the light and the icons do as in `drawTree`.
    context.imageSmoothingQuality = 'medium'
    const nextOnly = { camera, size, next }
    if (isSameView(near, seen) && !near.isJoined) {
      context.drawImage(near.light, 0, 0, size.width, size.height)
      drawLight(context, { ...scene, marked: [] }, nextOnly)
      context.drawImage(near.canvas, 0, 0, size.width, size.height)
    } else {
      this.putCopies(context, near, whole, seen)
      context.globalCompositeOperation = 'destination-over'
      drawLight(context, { ...scene, marked: [] }, nextOnly)
      context.globalCompositeOperation = 'source-over'
      this.stopping = window.setTimeout(() => {
        this.isStopped = true
        again()
      }, STOPPED_MS)
    }
    if (next) {
      drawNextPoint(context, next, camera, size)
    }
    drawMarks(context, marks, camera, size)
  }

  private putCopies(
    context: CanvasRenderingContext2D,
    near: Copy,
    whole: Copy | null,
    seen: Seen
  ): void {
    const at = placeOf(near, seen)
    const [x, y, width, height] = at
    const { size } = seen
    const isAll = x <= 0 && y <= 0 && x + width >= size.width && y + height >= size.height
    if (!isAll && isOf(whole, seen)) {
      context.drawImage(join(whole), ...placeOf(whole, seen))
      context.clearRect(...at)
    }
    context.drawImage(join(near), ...at)
  }

  private drawWhole(seen: Seen): void {
    if (isOf(this.whole, seen)) {
      return
    }
    clearTimeout(this.waiting)
    this.waiting = window.setTimeout(() => {
      const camera = fit(seen.scene.all, WHOLE, 0)
      this.whole = draw(this.whole, { ...seen, camera, size: WHOLE })
    }, STOPPED_MS)
  }

  stop(): void {
    clearTimeout(this.stopping)
    clearTimeout(this.waiting)
  }
}
