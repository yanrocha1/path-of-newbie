const LOOK_EVERY_MS = 1000

/** Looks once more some time after each look ended, for as long as `isStill`. */
export function lookAgain(
  look: () => Promise<void>,
  isStill: () => boolean
): { readonly later: () => void; readonly stop: () => void } {
  let timer: NodeJS.Timeout | null = null
  const stop = (): void => {
    if (timer) {
      clearTimeout(timer)
    }
    timer = null
  }
  const later = (): void => {
    stop()
    timer = setTimeout(() => {
      void look().then(() => {
        if (isStill()) {
          later()
        }
      })
    }, LOOK_EVERY_MS)
    timer.unref()
  }
  return { later, stop }
}
