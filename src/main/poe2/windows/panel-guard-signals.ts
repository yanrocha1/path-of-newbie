/** Places in what the app and the thread that watches it share. */
export const BEAT = 0
export const IS_OPEN = 1
/** The thread gave the clicks back to the game: the window is of no use any more. */
export const LET_GO = 2
/** Never changes: waiting for it is how the thread sleeps. */
const NEVER = 3

export type PanelSignals = { readonly state: Int32Array; readonly window: Float64Array }

export const newSignals = (): PanelSignals => ({
  state: new Int32Array(new SharedArrayBuffer(4 * Int32Array.BYTES_PER_ELEMENT)),
  window: new Float64Array(new SharedArrayBuffer(Float64Array.BYTES_PER_ELEMENT))
})

export const BEAT_MS = 500
/** Before Windows itself puts a dead copy of the window in its place, at five seconds. */
const MOST_SILENT = 6
export const SILENT_MS = BEAT_MS * MOST_SILENT

/** Counts looks and not the clock: a computer that slept is no app that stopped. */
export function createWatcher(
  { state, window }: PanelSignals,
  letGo: (window: number) => void
): () => void {
  let last = 0
  let silent = 0
  return () => {
    const beat = Atomics.load(state, BEAT)
    silent = beat === last ? silent + 1 : 0
    last = beat
    if (
      silent >= MOST_SILENT &&
      Atomics.load(state, IS_OPEN) === 1 &&
      Atomics.load(state, LET_GO) === 0
    ) {
      Atomics.store(state, LET_GO, 1)
      letGo(window[0])
    }
  }
}

/** With no panel open the thread only sleeps. Never returns. */
export function watchForever({ state }: PanelSignals, look: () => void): never {
  for (;;) {
    Atomics.wait(state, IS_OPEN, 0)
    look()
    Atomics.wait(state, NEVER, 0, BEAT_MS)
  }
}
