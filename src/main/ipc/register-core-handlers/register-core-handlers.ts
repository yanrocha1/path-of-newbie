import { registerAgentCliAutoUpdate } from '../settings/agent-cli-auto-update'
import { app } from 'electron'
import { registerAppHandlers } from '../app'
// poe2: register Path of Building 2 build import/storage and calculation engine IPC.
import { chatAttachmentStoreOf } from '../../poe2/attachments/chat-attachment-store'
import { registerPoe2Attachments } from '../../poe2/attachments/attachments-ipc'
import { registerPoe2AtlasHandlers } from '../../poe2/atlas/atlas-ipc'
import { registerPoe2NotebookHandlers } from '../../poe2/notebook/notebook-ipc'
import { registerPoe2GamePictures } from '../../poe2/game-pictures/game-pictures-ipc'
import { registerPoe2BuildHandlers } from '../../poe2/build/build-ipc'
import { accountNicknames } from '../../poe2/accounts/account-nicknames'
import { registerPoe2Accounts } from '../../poe2/accounts/accounts-ipc'
import { registerPoe2SignIn } from '../../poe2/sign-in/sign-in-ipc'
import { registerPoe2EngineHandlers } from '../../poe2/engine/pob-engine-ipc'
import { registerPoe2SwapHandlers } from '../../poe2/swap/swap-ipc'
import { registerPoe2BuildTools } from '../../poe2/build-tools/build-tools-ipc'
import { registerPoe2PathHandlers } from '../../poe2/paths/path-ipc'
import { registerPoe2ToGameHandlers } from '../../poe2/to-game/to-game-ipc'
import { registerPoe2Version } from '../../poe2/app-version/version-ipc'
import { registerPoe2CopiedItem } from '../../poe2/copied-item/copied-item-ipc'
import { registerPoe2Live } from '../../poe2/live/live-ipc'
import { registerPieceWishes } from '../../poe2/live/piece-wishes-ipc'
import { openTradeValues } from '../../poe2/trade-value'
import { registerPoe2Prices } from '../../poe2/prices/prices-ipc'
import { registerPoe2SessionHelp } from '../../poe2/session-help/session-help-ipc'
import { registerPoe2WebHandlers } from '../../poe2/web/web-ipc'
import { watchForClosing } from '../../poe2/report/closed-by-itself'
import { registerPoe2ReportHandlers } from '../../poe2/report/report-ipc'
import { trustWhatWindowsTrusts } from '../../poe2/windows-certificates'
// poe2: what the AI may read on this PC, by the person's choice.
import { registerPoe2ForgetHandler } from '../../poe2/forget-me'
import { registerPoe2Documents } from '../../poe2/documents/documents-ipc'
import { registerPoe2SavedDataHandlers } from '../../poe2/saved-data/saved-data-ipc'
import { restartApp } from '../../startup/quit/app-relaunch'
import { registerPoe2ApiKeys } from '../../poe2/api-keys/api-keys-ipc'
import { registerPoe2GameFilesHandlers } from '../../poe2/game-files/game-files-ipc'
import { getProfileUserDataPath } from '../../orca-profiles/profile-storage-paths'
import { showApp } from '../../poe2/windows/glance-window'
import { forgetWindowQuestion } from '../../poe2/windows/window-question'
import { registerPoe2WindowsHandlers } from '../../poe2/windows/windows-ipc'
import { registerBunAotRuntimeHandlers } from '../bun-aot-runtime'
import { registerWslDistroUnregisteredHandler } from '../wsl/wsl-distro-unregistered-handler'
import { canCreateWslHostService } from '../wsl/wsl-host-service-availability'
import { registerNonWindowsWslIpcStubs } from '../wsl/non-windows-wsl-ipc-stubs'
import { installProjectRuntimeGitRouter } from '../../workspaces/execution-host/project-runtime-git-router'
import type { Store } from '../../persistence/loading-store/store'
import { resolveDesktopAuthorizedPath } from '../filesystem/access/local-file-access-resolution'
import type { OrcaRuntimeService } from '../../runtime/orca-runtime'
import type { StatsCollector } from '../../stats/collector'
import { registerFilesystemHandlers } from '../filesystem/filesystem'
import type { CommitMessageAgentEnvironmentResolvers } from '../../text-generation/execution/commit-message-agent-environment'
import { registerFilesystemWatcherHandlers } from '../filesystem/watchers/filesystem-watcher-handlers'
import { registerGitHubHandlers } from '../source-control/github'
import { registerLazyGitLabHandlers } from '../source-control/lazy-gitlab-handlers'
import { registerLazyLinearHandlers } from '../linear/lazy-linear-handlers'
import { registerLazyJiraHandlers } from '../jira/lazy-jira-handlers'
import { registerLazyCrashReportingHandlers } from '../crash-reporting/lazy-crash-reporting-handlers'
import { registerStatsHandlers } from '../stats'
import { registerLazyRateLimitHandlers } from '../lazy-rate-limits-handlers'
import { registerRuntimeHandlers } from '../runtime'
import { registerRuntimeHostHandlers } from './runtime-host-handler-registration'
import { registerLazyEphemeralVmHandlers } from '../ephemeral-vm/lazy-ephemeral-vm-handlers'
import { registerLazyAiVaultHandlers } from '../ai-vault/lazy-ai-vault-handlers'
import { folderWorkspacePathsFromList } from '../../ai-vault/discovery/ai-vault-session-sources-registry'
import { registerLazyNativeChatHandlers } from '../lazy-native-chat-handlers'
import { registerLazyNativeChatFrameCaptureHandler } from '../../window/capture/lazy-native-chat-frame-capture'
import { registerNotificationHandlers } from '../notifications/notifications'
import { setAgentBrowserBridgeRef, registerBrowserHandlers } from '../browser/browser'
import { setTrustedBrowserRendererWebContentsId } from '../browser/browser-renderer-trust'
import { registerSessionHandlers } from '../session'
import { registerSettingsHandlers } from '../settings/settings'
import { installFloatingWorkspaceKeybindingSync } from '../../keybindings/floating-workspace-keybinding-sync'
import {
  registerLazySkillDeleteIpcHandlers,
  registerLazySkillsHandlers
} from '../skills/lazy-skills-handlers'
import { registerLazyWorkspacePortHandlers } from '../ports/lazy-workspace-ports-handlers'
import { registerLazyAutomationHandlers } from '../lazy-automations-handlers'
import { registerLazyKeybindingHandlers } from '../lazy-keybindings-handlers'
import { registerTelemetryHandlers } from '../telemetry'
import { registerPluginHandlers } from '../plugins/plugins'
import { registerUIHandlers, setTrustedUIRendererWebContentsId } from '../ui'
import { registerLazyEmulatorHandlers } from '../emulator/lazy-emulator-handlers'
import { registerLazySpeechHandlers } from '../lazy-speech-handlers'
import { registerOrcaProfileHandlers } from '../profiles/orca-profiles'
import { registerLazyCodexAccountHandlers } from '../accounts/lazy-codex-accounts-handlers'
import { registerAgentHookHandlers } from '../agent-hooks/agent-hooks'
import { getPtyIdForPaneKey } from '../pty/pane/key-state'
import { registerLazyClaudeAccountHandlers } from '../accounts/lazy-claude-accounts-handlers'
import { registerUpdaterHandlers } from '../../updater/lifecycle/updater-ipc-handlers'
import { registerLazyClipboardHandlers } from '../../window/clipboard/lazy-clipboard-ipc-handlers'
import { setTrustedClipboardRendererWebContentsId } from '../../window/clipboard/clipboard-ipc-sender-trust'
import { isDashboardPopoutRenderer } from '../../window/dashboard-popout-window'
import type { RateLimitService } from '../../rate-limits/service/rate-limit-service'
import type { CodexAccountService } from '../../codex-accounts/service'
import type { ClaudeAccountService } from '../../claude-accounts/service'
import type { AutomationService } from '../../automations/automation-service'
import type { AgentAwakeService } from '../../power/agent-awake-service'
import type { CrashReportStore } from '../../crash-reporting/reports/crash-report-store'
import type { KeybindingService } from '../../keybindings/keybinding-service'
import type { PluginService } from '../../plugins/plugin-service'
import type { PluginMarketplaceHandlerServicesSource } from '../plugins/lazy-plugin-marketplaces-ipc'
import {
  closeNotificationDismissalsBeforeRelaunch,
  type CoreHandlerLifecycleOptions
} from './core-handler-lifecycle'
import { registerLazyRareIpcHandlers } from './lazy-rare-ipc-handlers'
import { registerLazyAccountAndDiagnosticIpcHandlers } from './lazy-account-and-diagnostic-ipc-handlers'
import { registerLazySecondaryIpcHandlers } from './lazy-secondary-ipc-handlers'
import { registerLazySetupIpcHandlers } from './lazy-setup-ipc-handlers'

let registration: Promise<void> | null = null

export async function registerCoreHandlers(
  store: Store,
  runtime: OrcaRuntimeService,
  stats: StatsCollector,
  codexAccounts: CodexAccountService,
  claudeAccounts: ClaudeAccountService,
  rateLimits: RateLimitService,
  mainWindowWebContentsId: number | null = null,
  automations?: AutomationService,
  commitMessageAgentEnv?: CommitMessageAgentEnvironmentResolvers,
  agentAwakeService?: AgentAwakeService,
  crashReports?: CrashReportStore,
  keybindings?: KeybindingService,
  lifecycleOptions: CoreHandlerLifecycleOptions = {},
  pluginService?: PluginService,
  marketplaceServices?: PluginMarketplaceHandlerServicesSource
): Promise<void> {
  // macOS activation can replace the window without ending the app; refresh trusted IDs but register IPC once.
  setTrustedBrowserRendererWebContentsId(mainWindowWebContentsId)
  setTrustedClipboardRendererWebContentsId(mainWindowWebContentsId)
  setTrustedUIRendererWebContentsId(mainWindowWebContentsId)
  setAgentBrowserBridgeRef(runtime.getAgentBrowserBridge())
  const { rendererCheckpoint } = lifecycleOptions
  if (!rendererCheckpoint) {
    throw new Error('Renderer shutdown checkpoint must be composed before core handlers')
  }
  return (registration ??= (async () => {
    registerAppHandlers(store, {
      rendererCheckpoint,
      onBeforeRelaunch: lifecycleOptions.onBeforeRelaunch,
      onRelaunchCommitted: lifecycleOptions.onRelaunchCommitted,
      onQuit: lifecycleOptions.onQuit,
      // Restart/profile switching closes these through will-quit; this callback covers relaunch exit.
      onBeforeRelaunchExit: async () => {
        // Settle both first: a failed dismissal close must not cut the cookie save short.
        const [dismissals] = await Promise.allSettled([
          closeNotificationDismissalsBeforeRelaunch(runtime),
          import('../../browser/cookies/session-restore/browser-session-cookie-save-now').then(
            ({ flushBrowserSessionCookiesBeforeExit }) => flushBrowserSessionCookiesBeforeExit()
          )
        ])
        if (dismissals.status === 'rejected') {
          throw dismissals.reason
        }
      }
    })
    registerBunAotRuntimeHandlers(store)
    registerWslDistroUnregisteredHandler()
    registerLazyRareIpcHandlers(store)
    registerLazySetupIpcHandlers(store, codexAccounts, keybindings)
    registerLazyCodexAccountHandlers(codexAccounts, () => store.getSettings())
    registerAgentHookHandlers(runtime, { getPtyIdForPaneKey })
    registerLazyClaudeAccountHandlers(claudeAccounts, (change, held) =>
      runtime.moveRunningClaudePanes(change, held)
    )
    registerLazyAccountAndDiagnosticIpcHandlers(rateLimits)
    registerLazyRateLimitHandlers(rateLimits, codexAccounts, () => store.getSettings())
    registerGitHubHandlers(store, stats, runtime)
    registerLazyGitLabHandlers(store)
    registerLazySecondaryIpcHandlers(store, stats, runtime, keybindings)
    registerLazyLinearHandlers()
    registerLazyJiraHandlers(store, commitMessageAgentEnv)
    if (crashReports) {
      registerLazyCrashReportingHandlers(crashReports)
    }
    registerStatsHandlers(stats)
    registerNotificationHandlers(store, runtime)
    registerSettingsHandlers(store, agentAwakeService)
    registerAgentCliAutoUpdate(store, runtime)
    registerLazySkillsHandlers(store, runtime)
    registerLazySkillDeleteIpcHandlers(store, runtime)
    if (automations) {
      registerLazyAutomationHandlers(store, automations)
    }
    if (keybindings) {
      registerLazyKeybindingHandlers(keybindings, () => {
        void pluginService?.reconcileActivationState()
      })
      // Registration runs once per app; quitting stops the listener with the store it watches.
      app.once(
        'will-quit',
        installFloatingWorkspaceKeybindingSync({
          store,
          keybindings,
          onChanged: () => pluginService?.reconcileActivationState()
        })
      )
    }
    if (pluginService) {
      registerPluginHandlers(store, pluginService, marketplaceServices)
    }
    registerTelemetryHandlers(store)
    const orcaAccount = lifecycleOptions.orcaAccount
    if (!orcaAccount) {
      throw new Error('Orca account service must be initialized before core handlers')
    }
    registerOrcaProfileHandlers(store, orcaAccount, {
      onBeforeRelaunch: lifecycleOptions.onBeforeRelaunch,
      onRelaunchCommitted: lifecycleOptions.onRelaunchCommitted
    })
    registerBrowserHandlers(store)
    registerSessionHandlers(store, runtime)
    registerUIHandlers(store, { isDashboardPopoutRenderer })
    // poe2: PoE 2 build import, offline storage, calculation engine, and change broadcast.
    registerPoe2AtlasHandlers()
    registerPoe2NotebookHandlers()
    registerPoe2GamePictures()
    trustWhatWindowsTrusts()
    const poe2BuildStore = registerPoe2BuildHandlers()
    const poe2Folder = (): string => poe2BuildStore.getUserDataDir()
    const poe2Engine = registerPoe2EngineHandlers(poe2BuildStore)
    registerPoe2SwapHandlers(poe2BuildStore, poe2Engine)
    const poe2Measurer = registerPoe2PathHandlers(poe2BuildStore, poe2Engine)
    const poe2Live = registerPoe2Live(poe2BuildStore, poe2Engine, showApp)
    registerPieceWishes(poe2Engine, poe2Live.wishes)
    const poe2Prices = registerPoe2Prices(poe2Folder)
    registerPoe2BuildTools(poe2BuildStore, poe2Engine, poe2Measurer, poe2Live, poe2Prices)
    registerPoe2SessionHelp(poe2Folder, poe2Live.session, poe2Prices)
    const poe2Copied = registerPoe2CopiedItem(
      poe2BuildStore,
      poe2Engine,
      poe2Live.copied,
      undefined,
      poe2Prices,
      openTradeValues(poe2BuildStore, poe2Prices, () => poe2Live.desk.state())
    )
    registerPoe2ToGameHandlers(poe2BuildStore, poe2Engine)
    registerPoe2Version(poe2Folder)
    registerPoe2WebHandlers()
    const antigravity = registerPoe2SignIn(claudeAccounts, codexAccounts, store)
    registerPoe2Accounts(claudeAccounts, codexAccounts, store, antigravity)
    const poe2Reports = registerPoe2ReportHandlers(
      poe2BuildStore,
      () => accountNicknames(store.getSettings()),
      undefined,
      { folder: getProfileUserDataPath, crashedAt: watchForClosing(getProfileUserDataPath()) }
    )
    registerPoe2GameFilesHandlers()
    registerPoe2ApiKeys()
    const poe2Documents = registerPoe2Documents(getProfileUserDataPath)
    registerPoe2ForgetHandler(getProfileUserDataPath, [
      forgetWindowQuestion,
      () => poe2Copied.forgetValues(),
      () => poe2Live.forget(),
      () => poe2Documents.forget(),
      () => poe2Reports.forget()
    ])
    registerPoe2SavedDataHandlers(getProfileUserDataPath(), () => restartApp('renderer-request'))
    registerPoe2WindowsHandlers((version) => poe2Engine.getTreeData(version))
    registerLazyEmulatorHandlers((id) => runtime.getEmulatorBridge()?.getIosVideoStreamUrl(id))
    registerLazyWorkspacePortHandlers(store)
    registerFilesystemHandlers(store, commitMessageAgentEnv, (path) =>
      runtime.beforeEditorSave(path)
    )
    registerFilesystemWatcherHandlers()
    registerRuntimeHandlers(runtime)
    const hostsReady = registerRuntimeHostHandlers(
      store,
      () => runtime.getConnectorCloud()?.knownAccount() ?? null,
      lifecycleOptions.hostInitialization
    )
    if (process.platform === 'win32' || canCreateWslHostService()) {
      const [{ registerWslMoveWiring }, { registerWslDriveProjectHandlers }] = await Promise.all([
        import('../wsl/wsl-move-driver-wiring'),
        import('../wsl/wsl-drive-project-handlers')
      ])
      registerWslMoveWiring(store, runtime)
      registerWslDriveProjectHandlers(store, runtime)
    } else {
      registerNonWindowsWslIpcStubs()
    }
    installProjectRuntimeGitRouter(store)
    registerLazyEphemeralVmHandlers(store, pluginService)
    // Session history and terminal resume are not chats; skip booting an empty chat journal host.
    const ensureStructuredSessionOwnership = async () => {
      const { ensurePersistedStructuredAgentSessionHostUnlessRefused } =
        await import('../../runtime/agent-session/installation/structured-agent-session-host-refusal')
      return ensurePersistedStructuredAgentSessionHostUnlessRefused(() =>
        runtime.ensureStructuredAgentSessionHost()
      )
    }
    registerLazyAiVaultHandlers({
      ensureStructuredSessionOwnership,
      getAdditionalCodexHomePaths: lifecycleOptions.getAdditionalAiVaultCodexHomePaths,
      getFolderWorkspacePathsById: () => folderWorkspacePathsFromList(store.getFolderWorkspaces()),
      prepareSessionResume: lifecycleOptions.prepareAiVaultSessionResume
    })
    registerLazyNativeChatHandlers()
    registerLazyNativeChatFrameCaptureHandler()
    // poe2: apart, because our attachments use it too.
    const localChatAttachmentStore = chatAttachmentStoreOf(runtime)
    registerLazyClipboardHandlers((path) => resolveDesktopAuthorizedPath(path, store), {
      localChatAttachmentStore
    })
    // poe2: any file the person attaches, kept in the same store.
    registerPoe2Attachments(localChatAttachmentStore, poe2Engine)
    registerUpdaterHandlers()
    registerLazySpeechHandlers(store, commitMessageAgentEnv)
    void hostsReady.catch((error: unknown) =>
      console.warn('[startup] Host initialization failed:', error)
    )
    if (!lifecycleOptions.deferHostInitialization) {
      await hostsReady
    }
  })())
}
