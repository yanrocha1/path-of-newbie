import type { BrowserWindow } from 'electron'
import {
  currentWorkerEntryLayout,
  resolveWorkerThreadEntryPath
} from '../../worker-threads/worker-thread-entry-path'
import { spawnWorkerThread } from '../../worker-threads/worker-thread-spawn'
import {
  BEAT,
  IS_OPEN,
  LET_GO,
  newSignals,
  SILENT_MS,
  type PanelSignals
} from './panel-guard-signals'

export type PanelGuard = {
  readonly watch: (window: BrowserWindow) => void
  /** Asked over and over while it is open. False when the app had stopped: the window has to go. */
  readonly isWell: () => boolean
  readonly rest: () => void
}

const numberOf = (window: BrowserWindow): number => {
  const handle = window.getNativeWindowHandle()
  return handle.length >= 8 ? Number(handle.readBigInt64LE()) : handle.readInt32LE()
}

/** One thread for the whole app, from the first panel on; it sleeps while none is open. */
function startThread(): PanelSignals {
  const signals = newSignals()
  const entry = resolveWorkerThreadEntryPath(
    currentWorkerEntryLayout(__dirname),
    'poe2-panel-guard-entry.js'
  )
  const thread = spawnWorkerThread(entry, { name: 'poe2-panel-guard', workerData: signals })
  thread.on('error', (error) => console.error('[poe2] nobody watches the panel', error))
  thread.unref()
  return signals
}

export function createPanelGuard(): PanelGuard {
  let signals: PanelSignals | null = null
  let last = 0
  return {
    watch(window) {
      last = performance.now()
      if (process.platform !== 'win32') {
        return
      }
      try {
        signals ??= startThread()
        // Windows only lets it be made transparent later if it is of that kind from the start.
        window.setOpacity(1)
        signals.window[0] = numberOf(window)
        Atomics.store(signals.state, LET_GO, 0)
        Atomics.add(signals.state, BEAT, 1)
        Atomics.store(signals.state, IS_OPEN, 1)
        Atomics.notify(signals.state, IS_OPEN)
      } catch (error) {
        console.error('[poe2] nobody watches the panel', error)
      }
    },
    isWell() {
      const now = performance.now()
      const wasStopped = now - last >= SILENT_MS
      last = now
      if (signals) {
        Atomics.add(signals.state, BEAT, 1)
      }
      return !wasStopped && signals?.state[LET_GO] !== 1
    },
    rest() {
      if (signals) {
        Atomics.store(signals.state, IS_OPEN, 0)
      }
    }
  }
}
