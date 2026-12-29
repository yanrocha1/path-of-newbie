import type { Camera } from './tree-camera'

/** Milliseconds without a move, for the map to count as stopped. */
const REST = 120

/** Whether a map is on the move. */
export class MapMoves {
  private last: Camera | null = null
  private timer = 0

  /** Asked once for each drawing. `redraw` is called when it stops. */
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
    return this.timer !== 0
  }

  stop(): void {
    window.clearTimeout(this.timer)
    this.timer = 0
  }
}
