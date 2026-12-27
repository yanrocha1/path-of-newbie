// @vitest-environment happy-dom
import { cleanup, renderHook } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

const steps = vi.hoisted(() => ({ done: [] as string[] }))
vi.mock('../store/index', () => {
  const state = {
    workspaceSessionReady: false,
    settings: {},
    hydratePersistedUI() {},
    hydrateWorkspaceSession() {},
    hydrateTabsSession() {},
    reconnectPersistedTerminals: async () => void steps.done.push('conversations shown'),
    setHydrationSucceeded() {},
    setTerminalStartupRestorationReady() {},
    setContextualToursOnboardingVisible() {}
  }
  const useAppStore = (pick: (from: typeof state) => unknown): unknown => pick(state)
  return { useAppStore: Object.assign(useAppStore, { getState: () => state, setState() {} }) }
})
vi.mock('./startup/startup-ui-hydration', () => ({ hydratePersistedUIAfterStartupRead() {} }))
vi.mock('./chrome/ui-zoom', () => ({ syncZoomCSSVar() {} }))
vi.mock('./useRadixBodyPointerEventsRecovery', () => ({ useRadixBodyPointerEventsRecovery() {} }))
vi.mock('../runtime/hosts/capabilities/local-runtime-capabilities', () => ({
  ensureLocalRuntimeCapabilities: async () => {}
}))
vi.mock('../runtime/native-chat/local-sessions/local-structured-chats', () => ({
  restoreLocalStructuredChatsAtStartup: async () => {}
}))
vi.mock(
  '../runtime/local-structured-session-tabs-sync/use-local-structured-session-tabs-sync',
  () => ({ useLocalStructuredSessionTabsSync() {} })
)
vi.mock('../runtime/native-chat/agent-catalogs/host-structured-agents-sync', () => ({
  useHostStructuredAgentsSync() {}
}))
vi.mock('../runtime/native-chat/model-catalogs/host-model-catalog-snapshots-sync', () => ({
  useHostModelCatalogSnapshotsSync() {}
}))
vi.mock('../hooks/clipboard/menu/useAppMenuPaste', () => ({ useAppMenuPaste() {} }))
vi.mock('../hooks/app-commands/useAppMenuSelectionActions', () => ({
  useAppMenuSelectionActions() {}
}))
vi.mock('../hooks/text-input/paste/useLargeTextControlPaste', () => ({
  useLargeTextControlPaste() {}
}))
vi.mock('../runtime/sync-runtime-graph/graph-state', () => ({ mobilePublicationEpoch: 1 }))
vi.mock('../hooks/ipc-events/native-app/rate-limit-ipc-bridge', () => ({
  registerRateLimitIpcBridge() {}
}))
vi.mock('../components/native-chat/drafts/native-chat-draft-owner', () => ({
  resolveNativeChatDraftOwner: () => undefined
}))

const { createMemoryNativeChatComposerDraftStorage, setNativeChatComposerDraftStorageForTests } =
  await import('../components/native-chat/drafts/native-chat-composer-draft-storage')
const { readNativeChatComposerDraft } =
  await import('../components/native-chat/drafts/native-chat-composer-draft-store')
const { usePoe2AppBoot } = await import('./poe2-app-boot')

afterEach(cleanup)

it('brings back what was being written before a conversation is on the screen', async () => {
  Object.assign(window, {
    api: {
      settings: { get: async () => ({}) },
      ui: { get: async () => ({}) },
      session: { get: async () => ({}) },
      app: { prepareTerminalStartupRestoration: async () => {} }
    }
  })
  const storage = createMemoryNativeChatComposerDraftStorage()
  storage.drafts.set('agent-session:one', { text: 'E a minha bota?', images: [], savedAt: 1 })
  const loadAll = storage.loadAll
  storage.loadAll = async () => {
    await new Promise((resolve) => setTimeout(resolve, 20))
    steps.done.push('drafts read')
    return loadAll()
  }
  setNativeChatComposerDraftStorageForTests(storage)
  renderHook(usePoe2AppBoot)
  await vi.waitFor(() => expect(steps.done).toContain('conversations shown'))
  expect(steps.done).toEqual(['drafts read', 'conversations shown'])
  expect(readNativeChatComposerDraft('agent-session:one').text).toBe('E a minha bota?')
})
