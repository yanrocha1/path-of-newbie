import type { Camera, Size } from './tree-camera'
import type { Box } from './tree-scene'

/** How much of the map around what is seen is in the copy, for each side. */
const AROUND = 0.2
/** Larger or smaller than this many times, the copy is made again. */
const FAR = 1.5
/** Milliseconds without a move, for the map to be drawn sharp again. */
const REST = 120

type Scene = { readonly all: Box }
type Draw = (context: CanvasRenderingContext2D, camera: Camera, whole: Size) => void

/** While a map is dragged, or gets closer or farther, one picture of it goes along: the drawing is
 *  made again, sharp, when it stops. */
export class MovingCopy {
  private readonly layer = document.createElement('canvas')
  private of: { camera: Camera; size: Size; whole: Size; scene: Scene } | null = null
  private last: Camera | null = null
  private timer = 0

  /** Whether the map moves, asked once for each drawing. `redraw` is called when it stops. */
  isMoving({ x, y, scale }: Camera, redraw: () => void): boolean {
    const { last } = this
    this.last = { x, y, scale }
    if (last && (last.x !== x || last.y !== y || last.scale !== scale)) {
      this.stop()
      this.timer = window.setTimeout(() => {
        this.timer = 0
        redraw()
      }, REST)
    }
    if (this.timer === 0) {
      // The next move begins with a new picture.
      this.of = null
    }
    return this.timer !== 0
  }

  /** The scale it was drawn at. */
  get scale(): number | undefined {
    return this.of?.camera.scale
  }

  stop(): void {
    window.clearTimeout(this.timer)
    this.timer = 0
  }

  draw(
    context: CanvasRenderingContext2D,
    camera: Camera,
    { size, scene }: { size: Size; scene: Scene },
    draw: Draw
  ): void {
    // A place folded to nothing has no copy to take: the canvas would refuse it at every frame.
    if (size.width < 1 || size.height < 1) {
      return
    }
    const density = window.devicePixelRatio || 1
    if (!this.of || this.of.scene !== scene || !this.covers(camera, size)) {
      const whole = {
        width: Math.round(size.width * (1 + AROUND * 2)),
        height: Math.round(size.height * (1 + AROUND * 2))
      }
      this.layer.width = Math.round(whole.width * density)
      this.layer.height = Math.round(whole.height * density)
      const own = this.layer.getContext('2d')
      if (!own) {
        return draw(context, camera, size)
      }
      draw(own, camera, whole)
      this.of = { camera, size, whole, scene }
    }
    const { camera: from, whole } = this.of
    const larger = camera.scale / from.scale
    context.setTransform(density, 0, 0, density, 0, 0)
    context.clearRect(0, 0, size.width, size.height)
    context.imageSmoothingQuality = 'low'
    const left = size.width / 2 + (from.x - camera.x) * camera.scale - (whole.width / 2) * larger
    const top = size.height / 2 + (from.y - camera.y) * camera.scale - (whole.height / 2) * larger
    // Dragged between two pixels of the screen, it would blur.
    const at = (one: number): number => (larger === 1 ? Math.round(one * density) / density : one)
    context.drawImage(this.layer, at(left), at(top), whole.width * larger, whole.height * larger)
  }

  /** All that would be seen of the tree is in the copy. */
  private covers(camera: Camera, size: Size): boolean {
    if (!this.of || this.of.size !== size) {
      return false
    }
    const {
      camera: from,
      whole,
      scene: { all }
    } = this.of
    const larger = camera.scale / from.scale
    const isIn = (at: 'x' | 'y', length: 'width' | 'height', least: number, most: number) => {
      const [seen, kept] = [size[length] / 2 / camera.scale, whole[length] / 2 / from.scale]
      return (
        Math.max(least, camera[at] - seen) >= from[at] - kept &&
        Math.min(most, camera[at] + seen) <= from[at] + kept
      )
    }
    return (
      larger < FAR &&
      larger > 1 / FAR &&
      isIn('x', 'width', all.minX, all.maxX) &&
      isIn('y', 'height', all.minY, all.maxY)
    )
  }
}
