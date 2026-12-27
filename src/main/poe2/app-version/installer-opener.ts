import type { ReleaseToGet, UpdateProblem } from '../../../shared/poe2/app-version'
import { isSameFileNow } from './same-file'

const LOOK_MS = 1_000

/** What our installer (electron-builder's) reads: it is an update, so nothing of the person's is touched
 *  and the shortcuts stay, and the app opens at the end. */
export const INSTALLER_ARGS: readonly string[] = ['--updated', '--force-run']

export type ClosingApp = {
  /** Called when the app has written and closed everything, right before it ends. Gives the way back. */
  readonly atTheEnd: (then: () => void) => () => void
  readonly close: () => Promise<void>
  /** False once the closing was given up. */
  readonly isClosing: () => boolean
  /** False when Windows did not open it. */
  readonly start: (path: string, args: readonly string[]) => boolean
  /** Opens this same version again after it ends. */
  readonly reopen: () => void
  readonly leaveNote: (why: UpdateProblem) => void
}

/** The installer opens as the last thing the app does, so it never finds the app still writing. If it
 *  does not open, or the file changed meanwhile, this same version comes back and says so. It only
 *  answers when the app did not close after all. */
export function createInstallerOpener(app: ClosingApp, lookMs = LOOK_MS) {
  return async (path: string, wanted: ReleaseToGet['file']): Promise<void> => {
    const forget = app.atTheEnd(() => {
      const isRight = isSameFileNow(path, wanted)
      try {
        if (isRight && app.start(path, INSTALLER_ARGS)) {
          return
        }
      } catch (error) {
        console.error('[poe2] the installer did not open', error)
      }
      try {
        app.leaveNote(isRight ? 'notOpened' : 'wrong')
      } catch (error) {
        console.error('[poe2] why the installer did not open was not kept', error)
      }
      app.reopen()
    })
    try {
      await app.close()
      do {
        await new Promise((done) => setTimeout(done, lookMs))
      } while (app.isClosing())
    } finally {
      forget()
    }
  }
}
