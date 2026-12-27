import { app, ipcMain } from 'electron'
import { POE2_ANTIGRAVITY_CHANNELS } from '../../../shared/poe2/antigravity'
import { isOrcaAppWindowRenderer } from '../../ipc/renderer-requests/app-restart-request'
import type { Store } from '../../persistence/loading-store/store'
import { stopStructuredAgentChats } from '../../runtime/agent-session/lifecycle/structured-agent-chat-stop'
import type { SignInInProgress } from '../sign-in/sign-in-in-progress'
import { AntigravityAccount } from './account'
import { openAntigravity } from './program'

/** The sign-in with Google, begun and given up only by the person's click. */
export function registerPoe2Antigravity(
  signIn: SignInInProgress,
  store: Pick<Store, 'getSettings'>
): AntigravityAccount {
  const account = new AntigravityAccount({
    open: openAntigravity,
    signIn,
    proxy: () => store.getSettings(),
    stopChats: () => stopStructuredAgentChats('antigravity', 'Gemini')
  })
  app.once('will-quit', () => account.cancel())
  const handle = (channel: string, run: () => unknown): void => {
    ipcMain.handle(channel, (event) => {
      if (!isOrcaAppWindowRenderer(event.sender)) {
        throw new Error('Unauthorized renderer for Antigravity IPC')
      }
      return run()
    })
  }
  handle(POE2_ANTIGRAVITY_CHANNELS.signIn, () => account.signIn())
  handle(POE2_ANTIGRAVITY_CHANNELS.cancel, () => account.cancel())
  return account
}
