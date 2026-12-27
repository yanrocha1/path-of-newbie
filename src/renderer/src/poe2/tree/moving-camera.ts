import { fit, within, zoomAt, type Bounds, type Camera, type Size } from './tree-camera'
import type { Box } from './tree-scene'

type At = { x: number; y: number }
type Goal = { kind: 'zoom'; scale: number; at: At } | { kind: 'place'; camera: Camera }

/** Milliseconds to cover most of what is left of a move. */
const EASE = 65
const NEAR = 0.002

/** Where the map looks, and how it gets smoothly from one place to another. */
export class MovingCamera {
  now: Camera | null = null
  /** The person moved it, so another drawing of the same thing must not. */
  isMoved = false
  /** Under the person's hand right now, even if it did not move yet. */
  isHeld = false
  private goal: Goal | null = null
  private all: Bounds | null = null
  private size: Size | null = null

  frame(all: Bounds, size: Size): void {
    this.all = all
    this.size = size
    if (this.now) {
      this.now = within(this.now, all, size)
    }
  }

  rest(used: Box): void {
    if (this.size) {
      this.now = fit(used, this.size)
      this.goal = null
      this.isMoved = false
    }
  }

  /** At a place of its own: at once the first time, and then on the way there. */
  lookAt(camera: Camera): void {
    if (this.now) {
      this.goTo(camera)
    } else if (this.all && this.size) {
      this.now = within(camera, this.all, this.size)
    }
    this.isMoved = false
  }

  /** In the screen's pixels, at once: it is the person's own hand. */
  drag(dx: number, dy: number): void {
    const { now, all, size } = this
    if (now && all && size) {
      this.goal = null
      this.isMoved = true
      this.now = within({ ...now, x: now.x - dx / now.scale, y: now.y - dy / now.scale }, all, size)
    }
  }

  /** The same distance as `drag`, on the way there: a key has no hand to follow. */
  glide(dx: number, dy: number): void {
    const { now, goal } = this
    const from = goal?.kind === 'place' ? goal.camera : now
    if (from) {
      this.goTo({ ...from, x: from.x - dx / from.scale, y: from.y - dy / from.scale })
    }
  }

  /** Two fingers: also at once. */
  pinch(factor: number, at: At): void {
    const { now, all, size } = this
    if (now && all && size) {
      this.goal = null
      this.isMoved = true
      this.now = zoomAt(now, factor, at, all, size)
    }
  }

  zoom(factor: number, at?: At): void {
    const { now, all, size, goal } = this
    if (now && all && size) {
      const from = goal?.kind === 'zoom' ? goal.scale : now.scale
      const { scale } = within({ ...now, scale: from * factor }, all, size)
      this.goal = { kind: 'zoom', scale, at: at ?? { x: size.width / 2, y: size.height / 2 } }
      this.isMoved = true
    }
  }

  goTo(camera: Camera): void {
    const { all, size } = this
    if (all && size) {
      this.goal = { kind: 'place', camera: within(camera, all, size) }
      this.isMoved = true
    }
  }

  /** Back to the person's own points, on the way that `rest` jumps. */
  goHome(used: Box): void {
    if (this.size) {
      this.goTo(fit(used, this.size))
      this.isMoved = false
    }
  }

  /** One frame of the way; true while there is more of it. `Infinity` arrives now. */
  step(milliseconds: number): boolean {
    const { now, goal, all, size } = this
    if (!now || !goal || !all || !size) {
      return false
    }
    const part = 1 - Math.exp(-milliseconds / EASE)
    const wanted = goal.kind === 'zoom' ? goal.scale : goal.camera.scale
    const left = Math.log(wanted / now.scale)
    const isLast = Math.abs(left) < NEAR
    if (goal.kind === 'zoom') {
      this.now = zoomAt(
        now,
        isLast ? wanted / now.scale : Math.exp(left * part),
        goal.at,
        all,
        size
      )
      this.goal = isLast ? null : goal
      return !isLast
    }
    const { x, y } = goal.camera
    if (isLast && Math.hypot(x - now.x, y - now.y) * now.scale < 0.5) {
      this.now = goal.camera
      this.goal = null
      return false
    }
    this.now = {
      x: now.x + (x - now.x) * part,
      y: now.y + (y - now.y) * part,
      scale: now.scale * Math.exp(left * part)
    }
    return true
  }
}
