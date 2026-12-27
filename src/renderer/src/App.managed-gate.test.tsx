// @vitest-environment happy-dom
import { act, cleanup, render } from '@testing-library/react'
import { useEffect } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useAppStore } from './store'

const keybindingMountSpy = vi.fn()
const mountOrder: string[] = []

vi.mock('./hooks/app-commands/use-global-keybindings', () => ({
  useGlobalKeybindings: () => {
    useEffect(() => {
      keybindingMountSpy()
      mountOrder.push('global-keybindings')
    }, [])
  }
}))

vi.mock('./components/orca-profiles/ManagedSignInGate', () => ({
  ManagedSignInGate: () => <div data-testid="managed-signin-gate-stub" />
}))
vi.mock('./components/plugins/dialogs/PluginUpdateReviewHost', () => ({
  PluginUpdateReviewHost: () => null
}))
vi.mock('@/components/ui/sonner', () => ({ Toaster: () => null }))
vi.mock('@/components/ui/tooltip', () => ({
  TooltipProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>
}))
vi.mock('./components/dismiss/confirmation/confirmation-dialog', () => ({
  ConfirmationDialogProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>
}))
vi.mock('./components/browser-pane/page-prompts/browser-webauthn-account-dialog', () => ({
  BrowserWebAuthnAccountDialog: () => null
}))
vi.mock('./components/browser-pane/page-prompts/browser-extension-install-dialog', () => ({
  BrowserExtensionInstallDialog: () => null
}))
vi.mock('./components/browser-pane/page-prompts/browser-page-prompts', () => ({
  BrowserPagePrompts: () => null
}))
vi.mock('./components/link-actions/link-routing-preference-dialog', () => ({
  LinkRoutingPreferenceDialogProvider: ({ children }: { children: React.ReactNode }) => (
    <>{children}</>
  )
}))
vi.mock('./components/skills/freshness/SkillFreshnessNudge', () => ({
  SkillFreshnessNudge: () => null
}))
vi.mock('./components/terminal-pane/layout/close/PinnedTabCloseDialog', () => ({
  default: () => null
}))
vi.mock('./components/terminal-pane/layout/close/RunningTerminalCloseDialog', () => ({
  default: function RunningTerminalCloseDialogStub() {
    useEffect(() => {
      mountOrder.push('last-sibling')
    }, [])
    return null
  }
}))
vi.mock(
  './components/sidebar/workspace-creation/base-ref-update/WorktreeBaseFallbackDialog',
  () => ({
    default: () => null
  })
)
vi.mock('./components/provider-accounts/account-switch/AccountSwitchDialog', () => ({
  default: () => null
}))
vi.mock('./attention/unread/UnreadDockBadgeSync', () => ({
  UnreadDockBadgeSync: () => null
}))
vi.mock('./app-shell/AppBackgroundServices', () => ({
  AppBackgroundServices: () => null
}))
vi.mock('./poe2/shell/Poe2RootSurfaces', () => ({
  Poe2RootSurfaces: () => null
}))
vi.mock('./poe2/shell/Poe2Shell', () => ({
  Poe2Shell: function Poe2ShellStub() {
    useEffect(() => {
      mountOrder.push('workspace-shell')
      return () => {
        mountOrder.push('workspace-shell-unmount')
      }
    }, [])
    return null
  }
}))
vi.mock('./app-shell/chrome/WindowControls', () => ({
  WindowControls: () => null
}))
vi.mock('./app-shell/chrome/use-app-chrome-layout', () => ({
  useAppChromeLayout: () => ({
    activeView: 'workspace',
    creationLayoutActive: false,
    workspaceChromeActive: true,
    collapsedSidebarHeaderWidth: 64
  })
}))
vi.mock('./app-shell/storage/use-app-session-persistence', () => ({
  useAppSessionPersistence: () => {}
}))
vi.mock('./app-shell/use-app-shell-services', () => ({
  useAppShellServices: () => {}
}))
vi.mock('./app-shell/startup/use-app-startup-hydration', () => ({
  useAppStartupHydration: () => {}
}))
vi.mock('./components/native-chat/drafts/native-chat-draft-startup', () => ({
  startNativeChatDraftLoad: () => {}
}))
vi.mock('./lib/workspace/persistence/wsl-move-renderer-store-rewrites', () => ({
  runWslMoveRendererStoreRewrites: () => Promise.resolve()
}))
vi.mock('./lib/workspace/persistence/wsl-drive-unc-renderer-store-rewrites', () => ({
  runWslDriveUncRendererStoreRewrites: () => Promise.resolve()
}))
vi.mock('./app-shell/appearance/use-document-appearance', () => ({
  useDocumentAppearance: () => {}
}))
vi.mock('./components/floating-terminal/workspace/use-floating-workspace-panel', () => ({
  useFloatingWorkspacePanel: () => ({
    open: false,
    visibleTabCount: 0,
    openMaximized: () => {},
    setOpenWithFocus: () => {},
    cancelReturnFocusFrame: () => {}
  })
}))
vi.mock('./app-shell/storage/use-persisted-ui-writer', () => ({
  usePersistedUIWriter: () => {}
}))
vi.mock('./runtime/sync-runtime-graph/use-runtime-graph-sync', () => ({
  useRuntimeGraphSync: () => {}
}))
vi.mock('./app-shell/chrome/use-window-visibility-effects', () => ({
  useWindowVisibilityEffects: () => {}
}))
vi.mock('./components/workspace-space/SpaceWindowStatePublisher', () => ({
  SpaceWindowStatePublisher: () => null
}))
vi.mock('./components/plain-ssh-terminal/PlainSshTerminalPanels', () => ({
  PlainSshTerminalPanels: () => null
}))
vi.mock('./components/plugins/view/PluginShotReplayMount', () => ({
  PluginShotReplayMount: () => null
}))
vi.mock('./components/native-chat/selection-quotes/AddToChatPointMenuHost', () => ({
  AddToChatPointMenuHost: () => null
}))
vi.mock('./lib/workspace/activation/active-worktree-removal-successor', () => ({
  installActiveWorktreeRemovalSuccessor: () => () => {}
}))

import App from './App'

/** The menu's channels that App listens to, with nothing ever sent. */
const ui: Pick<
  typeof window.api.ui,
  'onAppMenuPaste' | 'onAppMenuSelectionAction' | 'onEditableContextPaste'
> = {
  onAppMenuPaste: () => () => {},
  onAppMenuSelectionAction: () => () => {},
  onEditableContextPaste: () => () => {}
}

describe('App without the sign-in gate and the global shortcuts of Orca', () => {
  const originalApi = window.api

  beforeEach(() => {
    keybindingMountSpy.mockClear()
    mountOrder.length = 0
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test stub only supplies what App reads: initialManagedDevice and the paste menu.
    window.api = {
      ...originalApi,
      orcaProfiles: {
        ...originalApi?.orcaProfiles,
        initialManagedDevice: true
      },
      ui
    } as unknown as typeof window.api
    useAppStore.setState({ orcaProfileAuthStatus: null })
  })

  afterEach(() => {
    cleanup()
    window.api = originalApi
  })

  // poe2: Orca's sign-in for company devices left App on purpose, with the channels it needs.
  it('shows only our shell, and keeps it through a company sign-in of Orca', () => {
    const { queryByTestId } = render(<App />)
    const showsOnlyOurs = (): void => {
      expect(queryByTestId('managed-signin-gate-stub')).toBeNull()
      expect(mountOrder).toEqual(['workspace-shell'])
      expect(keybindingMountSpy).not.toHaveBeenCalled()
    }
    showsOnlyOurs()

    act(() => {
      useAppStore.setState({
        orcaProfileAuthStatus: {
          activeProfileId: 'profile-1',
          persistence: 'none',
          state: 'local',
          configured: true,
          managedGate: {
            managed: true,
            blocked: true,
            reason: 'sign-in-required',
            source: 'macos-mdm',
            offlineGraceHours: 72
          }
        }
      })
    })
    showsOnlyOurs()
  })
})
