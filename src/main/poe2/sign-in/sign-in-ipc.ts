import { app, BrowserWindow, clipboard, ipcMain } from 'electron'
import { POE2_SIGN_IN_CHANNELS, type Poe2SignInProvider } from '../../../shared/poe2/sign-in'
import type { ClaudeAccountService } from '../../claude-accounts/service'
import type { CodexAccountService } from '../../codex-accounts/service'
import { isOrcaAppWindowRenderer } from '../../ipc/renderer-requests/app-restart-request'
import type { Store } from '../../persistence/loading-store/store'
import type { AntigravityAccount } from '../antigravity/account'
import { registerPoe2Antigravity } from '../antigravity/account-ipc'
import { claudeKeeper, codexKeeper } from './account-keepers'
import { claudeBrowserLogin } from './claude-browser-login'
import { codexBrowserLogin } from './codex-browser-login'
import { signInKeepingAccounts } from './keep-accounts'
import { claudeProgram, codexProgram } from './official-programs'
import { openInBrowser } from './open-in-browser'
import { SignInInProgress } from './sign-in-in-progress'

/** Signs in with the official programs hidden: the app opens their page and shows what to do. */
export function registerPoe2SignIn(
  claudeAccounts: ClaudeAccountService,
  codexAccounts: CodexAccountService,
  store: Pick<Store, 'getSettings'>
): AntigravityAccount {
  const signInOf = (provider: Poe2SignInProvider): SignInInProgress =>
    new SignInInProgress(provider, {
      open: (url) =>
        // The error may carry the address, so it is not logged.
        void openInBrowser(url).catch(() => console.warn('[poe2] the browser did not open')),
      copy: (text) => clipboard.writeText(text),
      changed: (state) => {
        for (const window of BrowserWindow.getAllWindows()) {
          if (!window.isDestroyed() && !window.webContents.isDestroyed()) {
            window.webContents.send(POE2_SIGN_IN_CHANNELS.changed, provider, state)
          }
        }
      }
    })
  const signIns = {
    claude: signInOf('claude'),
    codex: signInOf('codex'),
    antigravity: signInOf('antigravity')
  }
  if (process.platform === 'win32') {
    claudeAccounts.browserLogin = claudeBrowserLogin(signIns.claude, claudeProgram)
    codexAccounts.browserLogin = codexBrowserLogin(signIns.codex, codexProgram)
    const claude = claudeKeeper(claudeAccounts)
    const codex = codexKeeper(codexAccounts, store)
    claudeAccounts.signInKeeping = (again) => signInKeepingAccounts(claude, again)
    codexAccounts.signInKeeping = (again) => signInKeepingAccounts(codex, again)
    // The app may have been closed, or have fallen, in the middle of a sign-in.
    void claude.tidy()
    void codex.tidy()
    app.once('will-quit', () => {
      claudeAccounts.cancelPendingLogin()
      codexAccounts.cancelPendingLogin()
    })
  }
  const handle = (
    channel: string,
    run: (signIn: SignInInProgress, argument: unknown) => unknown
  ): void => {
    ipcMain.handle(channel, (event, provider: unknown, argument: unknown) => {
      if (!isOrcaAppWindowRenderer(event.sender)) {
        throw new Error('Unauthorized renderer for sign-in IPC')
      }
      if (provider !== 'claude' && provider !== 'codex' && provider !== 'antigravity') {
        throw new Error('Unknown sign-in provider')
      }
      return run(signIns[provider], argument)
    })
  }
  handle(POE2_SIGN_IN_CHANNELS.current, (signIn) => signIn.current())
  handle(POE2_SIGN_IN_CHANNELS.openAgain, (signIn) => signIn.openAgain())
  handle(POE2_SIGN_IN_CHANNELS.copyLink, (signIn) => signIn.copyLink())
  handle(POE2_SIGN_IN_CHANNELS.useCode, (signIn) => signIn.useCode())
  handle(POE2_SIGN_IN_CHANNELS.sendCode, (signIn, code) => signIn.sendCode(code))
  return registerPoe2Antigravity(signIns.antigravity, store)
}
