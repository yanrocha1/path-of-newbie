// poe2: minimal renderer boot replacing Orca's developer/IDE/SSH/WSL/mobile/plugin startup hooks.

import { useEffect } from 'react'
import { LOCAL_EXECUTION_HOST_ID } from '../../../shared/execution-host/execution-host'
import { getDefaultWorkspaceSession } from '../../../shared/orca-profiles/constants'
import { useAppStore } from '../store/index'
import { hydratePersistedUIAfterStartupRead } from './startup/startup-ui-hydration'
import { syncZoomCSSVar } from './chrome/ui-zoom'
import { useRadixBodyPointerEventsRecovery } from './useRadixBodyPointerEventsRecovery'
import { ensureLocalRuntimeCapabilities } from '../runtime/hosts/capabilities/local-runtime-capabilities'
import {
  startNativeChatDraftLoad,
  waitForNativeChatDraftsAtStartup
} from '../components/native-chat/drafts/native-chat-draft-startup'
import { restoreLocalStructuredChatsAtStartup } from '../runtime/native-chat/local-sessions/local-structured-chats'
import { useLocalStructuredSessionTabsSync } from '../runtime/local-structured-session-tabs-sync/use-local-structured-session-tabs-sync'
import { useHostStructuredAgentsSync } from '../runtime/native-chat/agent-catalogs/host-structured-agents-sync'
import { useHostModelCatalogSnapshotsSync } from '../runtime/native-chat/model-catalogs/host-model-catalog-snapshots-sync'
import { useAppMenuPaste } from '../hooks/clipboard/menu/useAppMenuPaste'
import { useAppMenuSelectionActions } from '../hooks/app-commands/useAppMenuSelectionActions'
import { useLargeTextControlPaste } from '../hooks/text-input/paste/useLargeTextControlPaste'
import { mobilePublicationEpoch } from '../runtime/sync-runtime-graph/graph-state'
import { registerRateLimitIpcBridge } from '../hooks/ipc-events/native-app/rate-limit-ipc-bridge'

/** Hydrates only the settings, UI state, local structured chats, and quota pill Path of Newbie uses. */
export function usePoe2AppBoot(): void {
  useRadixBodyPointerEventsRecovery()
  useLocalStructuredSessionTabsSync()
  useHostStructuredAgentsSync()
  useHostModelCatalogSnapshotsSync()
  useAppMenuPaste()
  useAppMenuSelectionActions()
  useLargeTextControlPaste()

  // Main lists no conversation until this window says it is here. It has no terminals to report, and
  // main/poe2/window-presence-policy.ts refuses anything more than this.
  const workspaceReady = useAppStore((state) => state.workspaceSessionReady)
  useEffect(() => {
    if (workspaceReady) {
      window.api.runtime
        .syncWindowGraph({
          rendererGeneration: mobilePublicationEpoch,
          tabs: [],
          leaves: [],
          mobileSessionTabs: []
        })
        .catch((error: unknown) => console.error('[poe2] main did not see this window', error))
    }
  }, [workspaceReady])

  // Keep the document dark for reused NativeChat surfaces without loading Orca plugin themes.
  useEffect(() => {
    document.documentElement.classList.add('dark')
  }, [])

  // Subscribe to settings broadcasts, menu "Settings", and read-only quota updates.
  useEffect(() => {
    const unsubs: (() => void)[] = []
    if (window.api.settings?.onChanged) {
      unsubs.push(
        window.api.settings.onChanged((updates) => {
          const current = useAppStore.getState().settings
          if (current) {
            useAppStore.setState({ settings: { ...current, ...updates } })
          }
        })
      )
    }
    if (window.api.ui?.onOpenSettings) {
      unsubs.push(
        window.api.ui.onOpenSettings(() => {
          useAppStore.getState().openSettingsPage()
        })
      )
      void window.api.ui.consumePendingOpenSettings?.().then((pending) => {
        if (pending) {
          useAppStore.getState().openSettingsPage()
        }
      })
    }
    if (window.api.rateLimits) {
      registerRateLimitIpcBridge(unsubs)
    }
    return () => {
      for (const unsub of unsubs) {
        unsub()
      }
    }
  }, [])

  // What was being written when the app closed. Before any other step: one that fails leaves it unread.
  useEffect(() => startNativeChatDraftLoad(), [])

  // Minimal startup hydration: settings, persisted UI, local workspace session, and saved chats.
  useEffect(() => {
    void ensureLocalRuntimeCapabilities()
    let cancelled = false

    void (async () => {
      try {
        const [settings, persistedUI, session] = await Promise.all([
          window.api.settings.get(),
          window.api.ui.get(),
          window.api.session.get(LOCAL_EXECUTION_HOST_ID).catch(() => getDefaultWorkspaceSession()),
          waitForNativeChatDraftsAtStartup()
        ])
        if (cancelled) {
          return
        }
        const state = useAppStore.getState()
        useAppStore.setState({ settings })
        hydratePersistedUIAfterStartupRead({
          persistedUI,
          cancelled,
          hydratePersistedUI: state.hydratePersistedUI
        })
        state.hydrateWorkspaceSession(session)
        state.hydrateTabsSession(session)
        await window.api.app.prepareTerminalStartupRestoration().catch(() => undefined)
        // There are no terminals to reopen, but only this marks the workspace ready, and until then no
        // conversation reaches the screen.
        await state.reconnectPersistedTerminals()
        if (cancelled) {
          return
        }
        await restoreLocalStructuredChatsAtStartup(useAppStore.getState().settings, (restore) =>
          restore()
        ).catch(() => undefined)
        if (cancelled) {
          return
        }
        syncZoomCSSVar()
        const after = useAppStore.getState()
        after.setHydrationSucceeded(true)
        after.setTerminalStartupRestorationReady(true)
        after.setContextualToursOnboardingVisible(true)
      } catch (error) {
        console.error('[poe2] startup hydration failed', error)
      }
    })()

    return () => {
      cancelled = true
    }
  }, [])
}
