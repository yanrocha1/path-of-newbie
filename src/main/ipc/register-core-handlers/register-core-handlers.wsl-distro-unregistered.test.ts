import { expect, it, vi } from 'vitest'
import { ipcMain } from 'electron'
import { WSL_CONFIRM_UNREGISTERED_DISTRO_CHANNEL } from '../../../shared/remote-runtime/wsl-hosts/wsl-distro-not-installed-refusal'
import { registerCoreHandlers } from './register-core-handlers'

// Every registrar is stubbed: this checks which ones run, not what they register.
vi.mock('electron', () => ({ app: { once: vi.fn() }, ipcMain: { handle: vi.fn() } }))
vi.mock('../app', () => ({ registerAppHandlers: vi.fn() }))
// poe2: stub the PoE 2 build and engine IPC registrars like every other core registrar here.
vi.mock('../../poe2/atlas/atlas-ipc', () => ({ registerPoe2AtlasHandlers: vi.fn() }))
vi.mock('../../poe2/build/build-ipc', () => ({ registerPoe2BuildHandlers: vi.fn() }))
vi.mock('../../poe2/engine/pob-engine-ipc', () => ({ registerPoe2EngineHandlers: vi.fn() }))
vi.mock('../../poe2/accounts/accounts-ipc', () => ({ registerPoe2Accounts: vi.fn() }))
vi.mock('../../poe2/sign-in/sign-in-ipc', () => ({ registerPoe2SignIn: vi.fn() }))
vi.mock('../../poe2/report/report-ipc', () => ({ registerPoe2ReportHandlers: vi.fn() }))
vi.mock('../../poe2/swap/swap-ipc', () => ({ registerPoe2SwapHandlers: vi.fn() }))
vi.mock('../../poe2/build-tools/build-tools-ipc', () => ({ registerPoe2BuildTools: vi.fn() }))
vi.mock('../../poe2/attachments/attachments-ipc', () => ({ registerPoe2Attachments: vi.fn() }))
vi.mock('../../poe2/paths/path-ipc', () => ({ registerPoe2PathHandlers: vi.fn() }))
vi.mock('../../poe2/to-game/to-game-ipc', () => ({ registerPoe2ToGameHandlers: vi.fn() }))
vi.mock('../../poe2/copied-item/copied-item-ipc', () => ({ registerPoe2CopiedItem: vi.fn() }))
vi.mock('../../poe2/game-files/game-files-ipc', () => ({ registerPoe2GameFilesHandlers: vi.fn() }))
vi.mock('../../poe2/api-keys/api-keys-ipc', () => ({ registerPoe2ApiKeys: vi.fn() }))
vi.mock('../../poe2/forget-me', () => ({ registerPoe2ForgetHandler: vi.fn() }))
vi.mock('../../poe2/game-pictures/game-pictures-ipc', () => ({ registerPoe2GamePictures: vi.fn() }))
vi.mock('../../poe2/live/live-ipc', () => ({ registerPoe2Live: () => ({ copied: {} }) }))
vi.mock('../../poe2/live/piece-wishes-ipc', () => ({ registerPieceWishes: vi.fn() }))
vi.mock('../../poe2/session-help/session-help-ipc', () => ({ registerPoe2SessionHelp: vi.fn() }))
vi.mock('../../poe2/app-version/version-ipc', () => ({ registerPoe2Version: vi.fn() }))
vi.mock('../bun-aot-runtime', () => ({ registerBunAotRuntimeHandlers: vi.fn() }))
vi.mock('../wsl/wsl-host-service-availability', () => ({
  canCreateWslHostService: vi.fn(() => false)
}))
vi.mock('../wsl/non-windows-wsl-ipc-stubs', () => ({ registerNonWindowsWslIpcStubs: vi.fn() }))
vi.mock('../../workspaces/execution-host/project-runtime-git-router', () => ({
  installProjectRuntimeGitRouter: vi.fn()
}))
vi.mock('../filesystem/access/local-file-access-resolution', () => ({
  resolveDesktopAuthorizedPath: vi.fn()
}))
vi.mock('../filesystem/filesystem', () => ({ registerFilesystemHandlers: vi.fn() }))
vi.mock('../filesystem/watchers/filesystem-watcher-handlers', () => ({
  registerFilesystemWatcherHandlers: vi.fn()
}))
vi.mock('../source-control/github', () => ({ registerGitHubHandlers: vi.fn() }))
vi.mock('../source-control/lazy-gitlab-handlers', () => ({ registerLazyGitLabHandlers: vi.fn() }))
vi.mock('../linear/lazy-linear-handlers', () => ({ registerLazyLinearHandlers: vi.fn() }))
vi.mock('../jira/lazy-jira-handlers', () => ({ registerLazyJiraHandlers: vi.fn() }))
vi.mock('../crash-reporting/lazy-crash-reporting-handlers', () => ({
  registerLazyCrashReportingHandlers: vi.fn()
}))
vi.mock('../stats', () => ({ registerStatsHandlers: vi.fn() }))
vi.mock('../lazy-rate-limits-handlers', () => ({ registerLazyRateLimitHandlers: vi.fn() }))
vi.mock('../runtime', () => ({ registerRuntimeHandlers: vi.fn() }))
vi.mock('./runtime-host-handler-registration', () => ({
  registerRuntimeHostHandlers: vi.fn(() => Promise.resolve())
}))
vi.mock('../ephemeral-vm/lazy-ephemeral-vm-handlers', () => ({
  registerLazyEphemeralVmHandlers: vi.fn()
}))
vi.mock('../ai-vault/lazy-ai-vault-handlers', () => ({ registerLazyAiVaultHandlers: vi.fn() }))
vi.mock('../../ai-vault/discovery/ai-vault-session-sources-registry', () => ({
  folderWorkspacePathsFromList: vi.fn()
}))
vi.mock('../lazy-native-chat-handlers', () => ({ registerLazyNativeChatHandlers: vi.fn() }))
vi.mock('../notifications/notifications', () => ({ registerNotificationHandlers: vi.fn() }))
vi.mock('../browser/browser', () => ({
  setAgentBrowserBridgeRef: vi.fn(),
  registerBrowserHandlers: vi.fn()
}))
vi.mock('../browser/browser-renderer-trust', () => ({
  setTrustedBrowserRendererWebContentsId: vi.fn()
}))
vi.mock('../session', () => ({ registerSessionHandlers: vi.fn() }))
vi.mock('../settings/agent-cli-auto-update', () => ({ registerAgentCliAutoUpdate: vi.fn() }))
vi.mock('../settings/settings', () => ({ registerSettingsHandlers: vi.fn() }))
vi.mock('../../keybindings/floating-workspace-keybinding-sync', () => ({
  installFloatingWorkspaceKeybindingSync: vi.fn()
}))
vi.mock('../skills/lazy-skills-handlers', () => ({
  registerLazySkillDeleteIpcHandlers: vi.fn(),
  registerLazySkillsHandlers: vi.fn()
}))
vi.mock('../ports/lazy-workspace-ports-handlers', () => ({
  registerLazyWorkspacePortHandlers: vi.fn()
}))
vi.mock('../lazy-automations-handlers', () => ({ registerLazyAutomationHandlers: vi.fn() }))
vi.mock('../lazy-keybindings-handlers', () => ({ registerLazyKeybindingHandlers: vi.fn() }))
vi.mock('../telemetry', () => ({ registerTelemetryHandlers: vi.fn() }))
vi.mock('../plugins/plugins', () => ({ registerPluginHandlers: vi.fn() }))
vi.mock('../ui', () => ({
  registerUIHandlers: vi.fn(),
  setTrustedUIRendererWebContentsId: vi.fn()
}))
vi.mock('../emulator/lazy-emulator-handlers', () => ({ registerLazyEmulatorHandlers: vi.fn() }))
vi.mock('../lazy-speech-handlers', () => ({ registerLazySpeechHandlers: vi.fn() }))
vi.mock('../profiles/orca-profiles', () => ({ registerOrcaProfileHandlers: vi.fn() }))
vi.mock('../accounts/lazy-codex-accounts-handlers', () => ({
  registerLazyCodexAccountHandlers: vi.fn()
}))
vi.mock('../agent-hooks/agent-hooks', () => ({ registerAgentHookHandlers: vi.fn() }))
vi.mock('../pty/pane/key-state', () => ({ getPtyIdForPaneKey: vi.fn() }))
vi.mock('../accounts/lazy-claude-accounts-handlers', () => ({
  registerLazyClaudeAccountHandlers: vi.fn()
}))
vi.mock('../../updater/lifecycle/updater-ipc-handlers', () => ({
  registerUpdaterHandlers: vi.fn()
}))
vi.mock('../../window/clipboard/lazy-clipboard-ipc-handlers', () => ({
  registerLazyClipboardHandlers: vi.fn()
}))
vi.mock('../../window/capture/lazy-native-chat-frame-capture', () => ({
  registerLazyNativeChatFrameCaptureHandler: vi.fn()
}))
vi.mock('../../window/clipboard/clipboard-ipc-sender-trust', () => ({
  setTrustedClipboardRendererWebContentsId: vi.fn()
}))
vi.mock('../../window/dashboard-popout-window', () => ({ isDashboardPopoutRenderer: vi.fn() }))
vi.mock('./core-handler-lifecycle', () => ({ closeNotificationDismissalsBeforeRelaunch: vi.fn() }))
vi.mock('./lazy-rare-ipc-handlers', () => ({ registerLazyRareIpcHandlers: vi.fn() }))
vi.mock('./lazy-account-and-diagnostic-ipc-handlers', () => ({
  registerLazyAccountAndDiagnosticIpcHandlers: vi.fn()
}))
vi.mock('./lazy-secondary-ipc-handlers', () => ({ registerLazySecondaryIpcHandlers: vi.fn() }))
vi.mock('./lazy-setup-ipc-handlers', () => ({ registerLazySetupIpcHandlers: vi.fn() }))
vi.mock('../wsl/wsl-move-driver-wiring', () => ({ registerWslMoveWiring: vi.fn() }))
vi.mock('../wsl/wsl-drive-project-handlers', () => ({ registerWslDriveProjectHandlers: vi.fn() }))

it('registers the channel a window uses to report an unregistered WSL distro', async () => {
  const stub = {
    getAgentBrowserBridge: vi.fn(),
    getSettings: vi.fn(),
    getFolderWorkspaces: vi.fn(() => [])
  }
  const lifecycle = {
    rendererCheckpoint: {},
    orcaAccount: {},
    deferHostInitialization: true
  }
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: every registrar these reach is a stub; none reads them.
  const args = [
    stub,
    stub,
    {},
    {},
    {},
    {},
    null,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    lifecycle
  ] as unknown as Parameters<typeof registerCoreHandlers>
  await registerCoreHandlers(...args)
  expect(ipcMain.handle).toHaveBeenCalledWith(
    WSL_CONFIRM_UNREGISTERED_DISTRO_CHANNEL,
    expect.any(Function)
  )
})
