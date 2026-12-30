import { app, BrowserWindow } from 'electron'
// poe2: this end looks like the person's own close, and the next opening offers a report of it.
import { noteFatalFailure } from '../../poe2/report/closed-by-itself'
import { quitProcess } from '../quit/process-quit-request'

// EX_SOFTWARE for forced exits; a quit that completes exits normally.
const FATAL_EXIT_CODE = 70
// Fatal quits measured under 1 s; short, with headroom for slow disks, so a wedged quit still exits.
const FATAL_QUIT_FALLBACK_MS = 5_000

/** Quit through the normal teardown without renderer prompts; main's state is unknown, so nobody may veto. */
export function quitAfterFatalException(): void {
  noteFatalFailure()
  setTimeout(() => app.exit(FATAL_EXIT_CODE), FATAL_QUIT_FALLBACK_MS).unref()
  try {
    if (!app.isReady()) {
      app.exit(FATAL_EXIT_CODE)
      return
    }
    quitProcess()
    // Skips the renderer's close confirmation and its unload save; window-all-closed keeps quitting via isQuitting.
    for (const window of BrowserWindow.getAllWindows()) {
      window.destroy()
    }
  } catch {
    app.exit(FATAL_EXIT_CODE)
  }
}
