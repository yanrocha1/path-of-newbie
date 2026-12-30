import { drawLight } from '../tree/draw-light'
import { drawTree, type TreeMarks } from '../tree/draw-tree'
import { letGo } from '../tree/let-go'
import type { Camera, Size } from '../tree/tree-camera'
import type { TreeScene } from '../tree/tree-scene'

export type Seen = {
  readonly scene: TreeScene
  readonly camera: Camera
  readonly size: Size
  /** Which of the game's drawings had arrived. */
  readonly art: number
}
export type Copy = Seen & {
  readonly canvas: HTMLCanvasElement
  /** The light of the sets, apart: that of the next point goes between it and the tree. */
  readonly light: HTMLCanvasElement
  /** The tree went over that light: on the move there is time for one picture, not for two. */
  isJoined: boolean
  readonly work: Making
}

const UNLIT: TreeMarks = { chosen: null, under: null, isUnlit: true }
const LIT: TreeMarks = { chosen: null, under: null }
/** The tree is drawn in strips of about this many pixels, so that no frame waits for all of it;
 *  those of the whole tree have more in them, and are half as tall. */
const STRIP_PIXELS = 48_000
const FEWEST = 24
/** Time a frame gives to them, and how many at most: the graphics card has its part to do later. */
const FRAME_MS = 7
/** With the hand still on the map. */
const BUSY_MS = 3
const MOST_A_FRAME = 6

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
export class Making {
  private readonly canvas: HTMLCanvasElement
  private readonly light: HTMLCanvasElement
  private readonly strips: number
  private readonly strip = document.createElement('canvas')
  private isOpen = false
  /** Which of the game's drawings each strip was made with. */
  private readonly made: number[] = []

  constructor(
    readonly seen: Seen,
    spare: Copy | null,
    /** The light and the tree in one picture, for one that is only seen on the move. */
    private readonly isJoined = false
  ) {
    const [width, height] = [pixelsOf(seen.size.width), pixelsOf(seen.size.height)]
    this.light = sized(spare?.light, width, height)
    this.canvas = isJoined ? this.light : sized(spare?.canvas, width, height)
    this.strips = Math.max(FEWEST, Math.round((width * height * (isJoined ? 2 : 1)) / STRIP_PIXELS))
  }

  /** What a frame has time for; the copy, once the last strip is in it. `isPatient`: the strips from
   *  before the last drawings of the game came are made again first. */
  go(art: number, isStill: boolean, isPatient = false): Copy | null {
    if (!this.isOpen) {
      // The memory of large canvases is asked for at the first stroke: that is a frame's work.
      this.isOpen = true
      for (const canvas of [this.canvas, this.light]) {
        canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height)
      }
      return null
    }
    const next = (): number =>
      this.made.length < this.strips
        ? this.made.length
        : isPatient
          ? this.made.findIndex((one) => one !== art)
          : -1
    this.drawSome(next, art, isStill)
    return next() === -1 ? this.copy() : null
  }

  /** All of it now. */
  goToEnd(): Copy {
    while (this.made.length < this.strips) {
      this.drawStrip(this.made.length, this.seen.art)
    }
    return this.copy()
  }

  isOfArt(art: number): boolean {
    return this.made.every((one) => one === art)
  }

  private drawSome(next: () => number, art: number, isStill: boolean): void {
    const start = performance.now()
    let spent = 0
    for (let count = 1; count <= MOST_A_FRAME; count += 1) {
      const at = next()
      if (at === -1) {
        return
      }
      this.drawStrip(at, art)
      spent = performance.now() - start
      if (spent + spent / count > (isStill ? FRAME_MS : BUSY_MS)) {
        return
      }
    }
  }

  letGo(): void {
    ;[this.canvas, this.light, this.strip].forEach(letGo)
  }

  copy(): Copy {
    const { seen, canvas, light, isJoined } = this
    return { ...seen, canvas, light, isJoined, work: this }
  }

  private drawStrip(at: number, art: number): void {
    this.made[at] = art
    const { seen, canvas, light, strip, strips } = this
    const { camera, size } = seen
    const density = window.devicePixelRatio || 1
    // In whole pixels, or a line would show between two of them.
    const top = Math.round((canvas.height * at) / strips)
    const tall = Math.round((canvas.height * (at + 1)) / strips) - top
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
    drawTree(pen, seen.scene, from, part, this.isJoined ? LIT : UNLIT)
    keep(canvas)
    if (this.isJoined) {
      return
    }
    pen.setTransform(density, 0, 0, density, 0, 0)
    pen.clearRect(0, 0, part.width, part.height)
    pen.imageSmoothingQuality = 'medium'
    drawLight(pen, seen.scene, { camera: from, size: part })
    keep(light)
  }
}
