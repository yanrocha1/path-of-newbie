/** Milliseconds without getting closer or farther, for the names to come back: a wheel turned slowly
 *  must not bring them between two of its notches. */
const BACK = 420
/** As the transition in map-words.css. */
const GOES = 120

/** The names step back while the map gets closer or farther: their points spread or close in, and no
 *  name would keep a place of its own. */
export class WordsAway {
  private scale = 0
  private since = 0
  private timer = 0
  private later = 0
  private heldUntil = 0
  private isAway = false

  /** Asked once for each drawing. `redraw` is called when they may come back. */
  look(scale: number, isMoving: boolean, redraw: () => void): 'here' | 'going' | 'gone' {
    if (this.scale !== 0 && this.scale !== scale && isMoving) {
      if (!this.isAway) {
        this.isAway = true
        this.since = performance.now()
      }
      window.clearTimeout(this.timer)
      this.timer = window.setTimeout(() => {
        this.timer = 0
        redraw()
      }, BACK)
    }
    this.scale = scale
    // Dragged meanwhile, they wait for the map to stop.
    this.isAway &&= this.timer !== 0 || isMoving || performance.now() < this.heldUntil
    return !this.isAway ? 'here' : performance.now() - this.since < GOES ? 'going' : 'gone'
  }

  /** One more drawing, when there is something left to put in its place: the others wait for it. */
  again(milliseconds: number, redraw: () => void): void {
    this.heldUntil = performance.now() + milliseconds - 1
    window.clearTimeout(this.later)
    this.later = window.setTimeout(redraw, milliseconds)
  }

  stop(): void {
    window.clearTimeout(this.later)
    window.clearTimeout(this.timer)
    this.timer = 0
  }
}
