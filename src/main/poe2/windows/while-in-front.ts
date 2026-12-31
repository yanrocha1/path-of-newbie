/** How soon what the person opened over the game leaves with it. */
const LOOK_MS = 250

/** Looks only until it is stopped, or tells that the person left. `looks`: how many in a row have to say
 *  so, for a window that takes the keyboard: going to it, Windows may say that nobody is in front. */
export function whileInFront(isInFront: () => boolean, left: () => void, looks = 1): () => void {
  let away = 0
  const timer = setInterval(() => {
    away = isInFront() ? 0 : away + 1
    if (away >= looks) {
      clearInterval(timer)
      left()
    }
  }, LOOK_MS)
  return () => clearInterval(timer)
}
