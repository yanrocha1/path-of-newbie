import { dirname } from 'node:path'
import { app } from 'electron'
import { spawnDetachedWithoutInheritance } from '@orca/process-host/isolated-detached-spawn'
import type { UpdateProblem } from '../../../shared/poe2/app-version'
import { mainProcessState } from '../../startup/main-process-state'
import { quitForInstaller, relaunchAppIfPossible } from '../../startup/quit/app-relaunch'
import { runWithLaunchPath } from '../../startup/shell-environment/hydrate-shell-path'
import type { ClosingApp } from './installer-opener'

/** The app's own normal closing, the one that writes the conversations and the rest. */
export function closingApp(leaveNote: (why: UpdateProblem) => void): ClosingApp {
  return {
    atTheEnd: (then) => {
      app.once('quit', then)
      return () => app.removeListener('quit', then)
    },
    close: quitForInstaller,
    isClosing: () => mainProcessState.isQuitting,
    // Apart from this app, or it would hold its files and end with it, and in its own folder, not in the
    // one it replaces. No administrator is asked for: an installer that wants one does not open.
    start: (program, args) =>
      runWithLaunchPath(() => {
        const child = spawnDetachedWithoutInheritance({ program, args, cwd: dirname(program) })
        child.on('error', (error) => console.error('[poe2] the installer did not open', error))
        return child.pid !== undefined
      }),
    reopen: () => relaunchAppIfPossible('renderer-request'),
    leaveNote
  }
}
