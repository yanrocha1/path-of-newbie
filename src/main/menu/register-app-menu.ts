import { BrowserWindow, Menu, app } from 'electron'
import { getEffectiveKeybindingsForAction } from '../../shared/keybindings/effective'
import type { KeybindingActionId, KeybindingOverrides } from '../../shared/keybindings/types'
import type { UpdateCheckOptions } from '../../shared/updater/update-status-types'
import { translateMain } from '../i18n/main-i18n'
import { createAppMenuSelectionItem, resolveNativeEditTarget } from './app-menu-selection-item'
import { createAppMenuQuitItems, type AppMenuQuitHandlers } from './app-menu-quit-item'
import { createAppMenuReloadAndDevToolsItems } from './app-menu-reload-devtools-items'
import { appMenuShortcutHint } from './app-menu-shortcut-hint'
import { labeledAppMenuRole } from './labeled-app-menu-role'
import { sendAppMenuPasteRequest } from '../window/editing/app-menu-paste-request'
import { createAppWindowMenu } from './app-menu-window'
import { POE2_APP_IDENTITY } from '../../shared/poe2/app-identity'

export type AppearanceMenuState = {
  showTasksButton: boolean
  showAutomationsButton: boolean
  showMobileButton: boolean
  showTitlebarAppName: boolean
  statusBarVisible: boolean
}

export type AppearanceMenuKey = keyof AppearanceMenuState

export function getNextDefaultOnAppearanceSettingValue(current: boolean | undefined): boolean {
  return !(current !== false)
}

type RegisterAppMenuOptions = AppMenuQuitHandlers & {
  onOpenSettings: () => void
  onOpenWorktreePalette: (window?: Electron.BaseWindow | null) => void
  onOpenSetupGuide: (window?: Electron.BaseWindow | null) => void
  onOpenFeatureTour: (window?: Electron.BaseWindow | null) => void
  onOpenCrashReport: (window?: Electron.BaseWindow | null) => void
  onCheckForUpdates: (options: UpdateCheckOptions) => void
  onBeforeReload?: (options: { ignoreCache: boolean; webContentsId: number }) => void
  onZoomIn: () => void
  onZoomOut: () => void
  onZoomReset: () => void
  onToggleLeftSidebar: () => void
  onToggleRightSidebar: () => void
  onToggleAppearance: (key: AppearanceMenuKey) => void
  getAppearanceState: () => AppearanceMenuState
  getKeybindings?: () => KeybindingOverrides | undefined
  toggleFocusedPageDevTools?: (
    focused: Electron.WebContents,
    window: Electron.BrowserWindow | null
  ) => boolean
  // app.name stays stable for Keychain; menus use the per-branch development label.
  appMenuLabel?: string
}

function buildAndApplyMenu(options: RegisterAppMenuOptions): void {
  const { onBeforeReload, onZoomIn, onZoomOut, onZoomReset, getKeybindings } = options

  const isMac = process.platform === 'darwin'
  const actionBindings = (actionId: KeybindingActionId): readonly string[] =>
    getEffectiveKeybindingsForAction(actionId, process.platform, getKeybindings?.())
  const shortcutHint = (label: string, actionId: KeybindingActionId) =>
    appMenuShortcutHint(label, actionBindings(actionId), process.platform)

  const appDisplayName = POE2_APP_IDENTITY.displayName

  // poe2: auto-update menu item removed and app labels use our single-source display name.
  const macAppMenu: Electron.MenuItemConstructorOptions = {
    label: options.appMenuLabel ?? app.name,
    submenu: [
      labeledAppMenuRole('about', 'menu.about', `About ${appDisplayName}`),
      labeledAppMenuRole('services', 'menu.services', 'Services'),
      { type: 'separator' },
      labeledAppMenuRole('hide', 'menu.hide', `Hide ${appDisplayName}`),
      labeledAppMenuRole('hideOthers', 'menu.hideOthers', 'Hide Others'),
      labeledAppMenuRole('unhide', 'menu.unhide', 'Show All'),
      { type: 'separator' },
      ...createAppMenuQuitItems(options, options.appMenuLabel ?? app.name)
    ]
  }

  const fileMenu: Electron.MenuItemConstructorOptions = {
    label: translateMain('menu.file', 'File'),
    // poe2: Orca's settings have no page here.
    submenu: createAppMenuQuitItems(options)
  }

  // Keep menu hints while non-macOS Ctrl+Z/Ctrl+Y reach focused terminal or DOM controls.
  const undoRedoOptions: Electron.MenuItemConstructorOptions = isMac
    ? {}
    : { registerAccelerator: false }
  const editMenu: Electron.MenuItemConstructorOptions = {
    label: translateMain('menu.edit', 'Edit'),
    submenu: [
      { role: 'undo', label: translateMain('menu.undo', 'Undo'), ...undoRedoOptions },
      { role: 'redo', label: translateMain('menu.redo', 'Redo'), ...undoRedoOptions },
      { type: 'separator' },
      labeledAppMenuRole('cut', 'menu.cut', 'Cut'),
      createAppMenuSelectionItem({
        action: 'copy',
        label: translateMain('menu.copy', 'Copy'),
        isMac
      }),
      {
        label: translateMain('menu.paste', 'Paste'),
        accelerator: 'CmdOrCtrl+V',
        click: () => {
          // Electron paste cannot resolve ownership among Orca terminal/chat surfaces.
          const focusedWindow = BrowserWindow.getFocusedWindow()
          if (focusedWindow) {
            // Focused DevTools must own paste over the renderer's last-focused terminal (#16285).
            const nativeTarget = resolveNativeEditTarget(focusedWindow)
            if (nativeTarget) {
              return nativeTarget.paste()
            }
            sendAppMenuPasteRequest(focusedWindow.webContents)
            return
          }

          // Native macOS panels leave no focused BrowserWindow; preserve first-responder Cmd+V.
          if (isMac) {
            Menu.sendActionToFirstResponder('paste:')
          }
        }
      },
      createAppMenuSelectionItem({
        action: 'select-all',
        label: translateMain('menu.selectAll', 'Select All'),
        isMac
      })
    ]
  }

  const viewMenu: Electron.MenuItemConstructorOptions = {
    label: translateMain('menu.view', 'View'),
    submenu: [
      ...createAppMenuReloadAndDevToolsItems({
        forceReloadBindings: actionBindings('app.forceReload'),
        onBeforeReload,
        toggleFocusedPageDevTools: options.toggleFocusedPageDevTools
      }),
      { type: 'separator' },
      {
        ...shortcutHint(translateMain('menu.resetSize', 'Reset Size'), 'zoom.reset'),
        click: () => onZoomReset()
      },
      {
        ...shortcutHint(translateMain('menu.zoomIn', 'Zoom In'), 'zoom.in'),
        click: () => onZoomIn()
      },
      {
        ...shortcutHint(translateMain('menu.zoomOut', 'Zoom Out'), 'zoom.out'),
        click: () => onZoomOut()
      },
      // poe2: no worktree palette or appearance items.
      { type: 'separator' },
      labeledAppMenuRole('togglefullscreen', 'menu.toggleFullScreen', 'Toggle Full Screen')
    ]
  }

  const windowMenu = createAppWindowMenu(translateMain('menu.window', 'Window'), isMac)

  const helpMenu: Electron.MenuItemConstructorOptions = {
    label: translateMain('menu.help', 'Help'),
    // poe2: no Orca tour, setup guide, crash form, or auto-update item.
    submenu: [labeledAppMenuRole('about', 'menu.about', `About ${appDisplayName}`)]
  }

  const template: Electron.MenuItemConstructorOptions[] = [
    ...(isMac ? [macAppMenu] : []),
    ...(isMac ? [] : [fileMenu]),
    editMenu,
    viewMenu,
    windowMenu,
    helpMenu
  ]

  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}

let lastRegisterOptions: RegisterAppMenuOptions | null = null

export function registerAppMenu(options: RegisterAppMenuOptions): void {
  lastRegisterOptions = options
  buildAndApplyMenu(options)
}

/** Rebuild from the latest options because Electron does not reactively update checked state. */
export function rebuildAppMenu(): void {
  if (lastRegisterOptions) {
    buildAndApplyMenu(lastRegisterOptions)
  }
}
