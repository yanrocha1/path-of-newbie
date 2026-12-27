import { translateMain } from '../i18n/main-i18n'
import { quitAndStopAllSessionsMenuText } from '../menu/app-menu-quit-item'
import type { TrayMenuItem } from './mac-menu-bar-tray'
import type { SystemTrayOptions } from './system-tray'
import { POE2_APP_IDENTITY } from '../../shared/poe2/app-identity'

// Tray/menu listeners lack IPC promise guards; contain action failures rather than throw fatally into main.
export function safeMenuAction(action: () => void): () => void {
  return () => {
    try {
      action()
    } catch (error) {
      console.error('[system-tray] menu action failed', error)
    }
  }
}

export function buildTrayMenu(opts: SystemTrayOptions, devLabel: string | null): TrayMenuItem[] {
  return [
    ...(devLabel
      ? ([
          // Label dev trays by worktree/branch to distinguish concurrent instances.
          { label: devLabel, enabled: false },
          { type: 'separator' }
        ] satisfies TrayMenuItem[])
      : []),
    {
      id: 'open',
      // poe2: show our localized app display name in the tray menu.
      label: translateMain('tray.openOrca', `Open ${POE2_APP_IDENTITY.displayName}`),
      click: safeMenuAction(() => opts.onOpen())
    },
    { type: 'separator' },
    // poe2: remove Check for Updates from the tray menu.
    ...(process.platform === 'darwin'
      ? ([
          {
            id: 'settings',
            label: translateMain('menu.settings', 'Settings'),
            click: safeMenuAction(() => opts.onOpenSettings())
          },
          { type: 'separator' }
        ] satisfies TrayMenuItem[])
      : []),
    ...(opts.onQuitAndStopAllSessions
      ? ([
          {
            id: 'quit-completely',
            ...quitAndStopAllSessionsMenuText(),
            click: safeMenuAction(opts.onQuitAndStopAllSessions)
          }
        ] satisfies TrayMenuItem[])
      : []),
    {
      id: 'quit',
      label: translateMain('tray.quit', 'Quit'),
      click: safeMenuAction(() => opts.onQuit())
    }
  ]
}
