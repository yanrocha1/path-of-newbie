/** Gives the memory of a canvas back at once: off the page, it would be held until the browser next
 *  cleans up, which may take minutes. */
export function letGo(canvas: HTMLCanvasElement | null | undefined): void {
  if (canvas) {
    canvas.width = 0
    canvas.height = 0
  }
}
