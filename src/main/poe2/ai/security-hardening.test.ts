import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { isAllowedExternalHttpUrl } from '../../../shared/poe2/external-url'
import {
  isPoe2AllowedIpcHandleChannel,
  POE2_ALLOWED_IPC_HANDLE_CHANNELS
} from '../../../shared/poe2/ipc-allowlist'
import { POE2_ALLOWED_PRELOAD_API } from '../../../shared/poe2/preload-allowlist'
import { filterAllowedPreloadApi } from '../../../shared/poe2/preload-filter'
import { isPoe2AllowedRuntimeRpcMethod } from '../../../shared/poe2/rpc-allowlist'
import { claudeBackgroundArgs } from '../../../shared/text-generation/launch/claude-background-run-isolation'
import { acpLaunchInstructions } from '../../acp/launch/acp-instructions'
import { acpLaunchSpecFor } from '../../acp/launch/acp-launch-registry'
import { forgetPretendKeys, keyChat, pretendKeys } from '../api-keys/pretend-keys.test-support'
import { acpStructuredPermissionHandler } from '../../acp/requests/acp-structured-permission-handler'
import { CODEX_DISABLE_PLUGINS_ARGS } from '../../codex-cli/codex-read-only-app-server-args'
import { STRUCTURED_AGENT_RUNTIME_CATALOG } from '../../runtime/agent-session/installation/structured-agent-runtime-metadata'
import { admittedRecord } from '../../runtime/agent-session/launch/structured-agent-launch-record-admission'
import { guardAllowedIpcArgs, installPoe2IpcGuard, type GuardableIpcMain } from '../ipc-guard'
import {
  assertPoe2AllowedAiAgent,
  assertPoe2GameHelperMode,
  POE2_ALLOWED_AI_AGENTS
} from './allowed-agents'
import {
  CLAUDE_HELPER_DISALLOWED_TOOLS,
  claudeHelperOptions,
  claudeHelperToolCheck
} from './claude'
import { CLAUDE_HELPER_ENV, CLAUDE_HELPER_PROBE_ARGS } from './claude-settings'
import { withCodexHelperProgramArgs } from './codex'
import { filterClaudeHelperEnv, filterCodexHelperEnv } from './child-env-allowlist'
import {
  buildOpenCodeHelperLaunch,
  opencodeHelperConfig,
  parseOpenCodeMajorVersion
} from './opencode'
import { scrubOpenCodeAcpEnvironment } from '../../opencode/acp/opencode-acp-environment'
import { resolveProviderChildEnv } from '../../provider-process/provider-process-launch'

let tempRoot: string

beforeEach(async () => {
  tempRoot = await mkdtemp(path.join(tmpdir(), 'poe2-sec14-'))
})

afterEach(async () => {
  await rm(tempRoot, { recursive: true, force: true })
})

describe('Item 1: Deny-by-default window.api, main IPC, runtime RPC, and parameter guards', () => {
  it('exposes ONLY allowlisted namespaces/methods on window.api and drops dangerous or future upstream APIs', () => {
    const fakeFullApi: Record<string, unknown> = {
      platform: { get: () => ({ platform: 'win32' }) },
      poe2Build: {
        getCurrent: vi.fn(),
        importCode: vi.fn(),
        importLink: vi.fn(),
        importFile: vi.fn(),
        clear: vi.fn(),
        onChanged: vi.fn(),
        futureUnauthorizedMethod: vi.fn()
      },
      shell: {
        openUrl: vi.fn(),
        openPath: vi.fn(),
        openInFileManager: vi.fn(),
        openInExternalEditor: vi.fn(),
        pickDirectory: vi.fn()
      },
      fs: {
        readFile: vi.fn(),
        writeFile: vi.fn(),
        readDir: vi.fn(),
        deletePath: vi.fn(),
        createDir: vi.fn()
      },
      pty: { spawn: vi.fn() },
      git: { commit: vi.fn() },
      ssh: { connect: vi.fn() },
      automations: { create: vi.fn() },
      plugins: { install: vi.fn() },
      hooks: { run: vi.fn() },
      skills: { install: vi.fn() },
      mobile: { pair: vi.fn() },
      wsl: { isAvailable: vi.fn() },
      gh: { createPr: vi.fn() },
      linear: { createIssue: vi.fn() },
      ephemeralVm: { start: vi.fn() },
      cli: { install: vi.fn() },
      updater: { check: vi.fn() },
      browser: { open: vi.fn() },
      aiVault: { search: vi.fn() },
      antigravityAccounts: { list: vi.fn() },
      deepseekCredentials: { get: vi.fn() },
      telemetryTrack: vi.fn(),
      brandNewUpstreamNamespace: { doAnything: vi.fn() }
    }

    const exposed = filterAllowedPreloadApi(fakeFullApi)
    expect(Object.keys(exposed).every((k) => k in POE2_ALLOWED_PRELOAD_API)).toBe(true)
    expect(exposed.pty).toBeUndefined()
    expect(exposed.git).toBeUndefined()
    expect(exposed.ssh).toBeUndefined()
    expect(exposed.automations).toBeUndefined()
    expect(exposed.plugins).toBeUndefined()
    expect(exposed.hooks).toBeUndefined()
    expect(exposed.skills).toBeUndefined()
    expect(exposed.mobile).toBeUndefined()
    expect(exposed.wsl).toBeUndefined()
    expect(exposed.gh).toBeUndefined()
    expect(exposed.linear).toBeUndefined()
    expect(exposed.ephemeralVm).toBeUndefined()
    expect(exposed.cli).toBeUndefined()
    expect(exposed.updater).toBeUndefined()
    expect(exposed.browser).toBeUndefined()
    expect(exposed.aiVault).toBeUndefined()
    expect(exposed.antigravityAccounts).toBeUndefined()
    expect(exposed.deepseekCredentials).toBeUndefined()
    expect(exposed.telemetryTrack).toBeUndefined()
    expect(exposed.brandNewUpstreamNamespace).toBeUndefined()

    expect(Object.keys(exposed.shell as object)).toEqual(['openUrl'])
    expect(Object.keys(exposed.fs as object)).toEqual(['readFile', 'writeFile'])
    expect((exposed.poe2Build as Record<string, unknown>).futureUnauthorizedMethod).toBeUndefined()
  })

  it('never registers disallowed or brand-new upstream IPC channels in main', () => {
    const registeredHandles = new Map<string, (...args: unknown[]) => unknown>()
    const registeredOn = new Map<string, (...args: unknown[]) => void>()
    const fakeIpc: GuardableIpcMain = {
      handle: (ch, fn) => {
        registeredHandles.set(ch, fn)
      },
      removeHandler: (ch) => {
        registeredHandles.delete(ch)
      },
      on: (ch, fn) => {
        registeredOn.set(ch, fn)
      }
    }

    const stats = installPoe2IpcGuard(fakeIpc, () => tempRoot)
    const blockedCandidates = [
      'pty:spawn',
      'git:commit',
      'ssh:connect',
      'plugins:install',
      'automations:create',
      'mobile:startPairing',
      'fs:readDir',
      'fs:deletePath',
      'shell:openPath',
      'shell:openInExternalEditor',
      'updater:check',
      'ephemeralVm:resumeWorkspace',
      'antigravityAccounts:list',
      'futureOrca:brandNewDangerousChannel'
    ]
    for (const ch of blockedCandidates) {
      fakeIpc.handle(ch, () => 'should-never-run')
      expect(registeredHandles.has(ch)).toBe(false)
      expect(stats.blockedHandleChannels.has(ch)).toBe(true)
      expect(isPoe2AllowedIpcHandleChannel(ch)).toBe(false)
    }

    fakeIpc.on('futureOrca:brandNewEvent', () => {})
    expect(registeredOn.has('futureOrca:brandNewEvent')).toBe(false)
    expect(stats.blockedOnChannels.has('futureOrca:brandNewEvent')).toBe(true)

    // Allowed channel registers and runs through the argument guard.
    const openUrlSpy = vi.fn()
    fakeIpc.handle('shell:openUrl', openUrlSpy)
    expect(registeredHandles.has('shell:openUrl')).toBe(true)
    const guardedOpen = registeredHandles.get('shell:openUrl')!
    expect(() => guardedOpen({}, 'file:///C:/Windows/win.ini')).toThrow(/http and https/i)
    expect(openUrlSpy).not.toHaveBeenCalled()
    guardedOpen({}, 'https://pathofexile2.com/')
    expect(openUrlSpy).toHaveBeenCalledWith({}, 'https://pathofexile2.com/')
  })

  it('enforces strict URL, companion-file-only fs, cwd stripping, settings keys, and runtime RPC allowlist', () => {
    // External URLs
    expect(isAllowedExternalHttpUrl('https://pathofexile2.com/')).toBe(true)
    expect(isAllowedExternalHttpUrl('http://example.com/build')).toBe(true)
    expect(isAllowedExternalHttpUrl('https://pathofexile.com@evil.com/')).toBe(false)
    expect(isAllowedExternalHttpUrl('https://a:b@evil.com/')).toBe(false)
    expect(isAllowedExternalHttpUrl('file:///C:/Windows/win.ini')).toBe(false)
    expect(isAllowedExternalHttpUrl('javascript:alert(1)')).toBe(false)
    expect(isAllowedExternalHttpUrl('ms-settings:windowsupdate')).toBe(false)
    expect(isAllowedExternalHttpUrl('https://example.com/\r\nfoo')).toBe(false)

    // Companion files ONLY for fs:readFile / fs:writeFile
    const okPrefs = path.join(tempRoot, 'floating-workspace', 'app-preferences.json')
    const okSummary = path.join(tempRoot, 'floating-workspace', 'build-summary.json')
    expect(guardAllowedIpcArgs('fs:readFile', [{ filePath: okPrefs }], () => tempRoot)).toEqual([
      { filePath: okPrefs }
    ])
    expect(
      guardAllowedIpcArgs('fs:writeFile', [{ filePath: okSummary, content: '{}' }], () => tempRoot)
    ).toEqual([{ filePath: okSummary, content: '{}' }])

    for (const badPath of [
      'C:\\Windows\\win.ini',
      path.join(tempRoot, 'poe2-build.json'),
      path.join(tempRoot, 'floating-workspace', 'other.txt'),
      path.join(tempRoot, 'floating-workspace', '..', 'poe2-build.json'),
      `${okPrefs}\0.txt`
    ]) {
      expect(() =>
        guardAllowedIpcArgs('fs:readFile', [{ filePath: badPath }], () => tempRoot)
      ).toThrow(/IPC policy/i)
    }
    expect(() =>
      guardAllowedIpcArgs(
        'fs:readFile',
        [{ filePath: okPrefs, connectionId: 'ssh-host' }],
        () => tempRoot
      )
    ).toThrow(/IPC policy/i)

    // app:getFloatingTerminalCwd always strips renderer-supplied path
    expect(
      guardAllowedIpcArgs(
        'app:getFloatingTerminalCwd',
        [{ path: 'C:\\Windows\\System32', requireTrusted: false }],
        () => tempRoot
      )
    ).toEqual([{ path: '', requireTrusted: true }])

    // An account is chosen by its id: null would go back to the person's own login on this PC.
    for (const bad of [undefined, { accountId: null }, { accountId: '' }, { accountId: 1 }]) {
      expect(() => guardAllowedIpcArgs('claudeAccounts:select', [bad], () => tempRoot)).toThrow(
        'an account id is needed'
      )
    }
    expect(
      guardAllowedIpcArgs(
        'claudeAccounts:select',
        [{ accountId: 'a', runtime: 'wsl' }],
        () => tempRoot
      )
    ).toEqual([{ accountId: 'a' }])
    expect(guardAllowedIpcArgs('codexAccounts:add', [{ runtime: 'wsl' }], () => tempRoot)).toEqual(
      []
    )

    // settings:set strips dangerous settings keys
    expect(
      guardAllowedIpcArgs(
        'settings:set',
        [
          {
            theme: 'dark',
            uiLanguage: 'pt',
            nativeChatPromptSuggestions: false,
            floatingTerminalCwd: 'C:\\Users\\victim',
            automaticUpdateMode: 'auto',
            claudeLaunchArgs: '--dangerously-skip-permissions'
          }
        ],
        () => tempRoot
      )
    ).toEqual([{ theme: 'dark', uiLanguage: 'pt', nativeChatPromptSuggestions: false }])

    // runtime:call / runtime:subscribe RPC allowlist
    expect(isPoe2AllowedRuntimeRpcMethod('agentSession.create')).toBe(true)
    expect(isPoe2AllowedRuntimeRpcMethod('agentSession.send')).toBe(true)
    expect(isPoe2AllowedRuntimeRpcMethod('session.tabs.subscribeAll')).toBe(true)
    expect(isPoe2AllowedRuntimeRpcMethod('status.get')).toBe(true)
    for (const blockedRpc of [
      'terminal.create',
      'files.read',
      'git.commit',
      'ssh.connect',
      'plugins.install',
      'pairing.start',
      'mobileRelay.connect',
      'agentSession.mcp',
      'agentSession.backgroundCommand',
      'agentSession.reveal',
      'agentSession.readVisual',
      'agentSession.approveAutoReviewDenial',
      'agentSession.conversationCommand',
      'session.tabs.createTerminal',
      'session.tabs.openFile',
      'futureOrca.newDangerousRpc'
    ]) {
      expect(isPoe2AllowedRuntimeRpcMethod(blockedRpc)).toBe(false)
      expect(() =>
        guardAllowedIpcArgs('runtime:call', [{ method: blockedRpc }], () => tempRoot)
      ).toThrow(/IPC policy/i)
    }

    // Sanity: no dangerous channel leaked into POE2_ALLOWED_IPC_HANDLE_CHANNELS
    for (const ch of POE2_ALLOWED_IPC_HANDLE_CHANNELS) {
      expect(ch).not.toMatch(
        /^(pty:|git:|ssh:|plugins:|automations:|mobile:|wsl:|gh:|gl:|linear:|jira:|ephemeralVm:|updater:|browser:|aiVault:|skills:|hooks:)/
      )
    }
  })
})

describe('Item 2: Only the four AIs of the app allowed, always failing closed without game-helper locks', () => {
  it('registers ONLY antigravity, claude, codex, opencode, and opencode2 in STRUCTURED_AGENT_RUNTIME_CATALOG', () => {
    const ids = STRUCTURED_AGENT_RUNTIME_CATALOG.map(
      (entry) => entry.metadata.definition.agent
    ).sort()
    expect(ids).toEqual(['antigravity', 'claude', 'codex', 'opencode', 'opencode2'])
    for (const id of ids) {
      expect(POE2_ALLOWED_AI_AGENTS.has(id)).toBe(true)
    }
  })

  it('rejects any disallowed agent or missing/non-game-helper readOnly mode in launch admission', () => {
    expect(() => assertPoe2AllowedAiAgent('gemini')).toThrow(/not allowed/i)
    expect(() => assertPoe2AllowedAiAgent('cursor')).toThrow(/not allowed/i)
    expect(() => assertPoe2GameHelperMode('claude', null)).toThrow(/game-helper/i)
    expect(() => assertPoe2GameHelperMode('codex', 'look-around')).toThrow(/game-helper/i)

    expect(() =>
      admittedRecord(
        {
          agent: 'gemini',
          cwd: tempRoot,
          readOnly: 'game-helper'
        } as unknown as Parameters<typeof admittedRecord>[0],
        {} as unknown as Parameters<typeof admittedRecord>[1],
        'session-1'
      )
    ).toThrow(/not allowed/i)

    expect(() =>
      admittedRecord(
        {
          agent: 'claude',
          cwd: tempRoot,
          readOnly: null
        } as unknown as Parameters<typeof admittedRecord>[0],
        {} as unknown as Parameters<typeof admittedRecord>[1],
        'session-2'
      )
    ).toThrow(/game-helper/i)
  })
})

describe('Item 3: OpenCode fails closed on missing instructions/version', () => {
  it('parses only known major versions 1 and 2, and rejects null or unknown versions', () => {
    expect(parseOpenCodeMajorVersion('1.4.2')).toBe(1)
    expect(parseOpenCodeMajorVersion('2.0.16')).toBe(2)
    expect(parseOpenCodeMajorVersion('v2.1.0-beta.1')).toBe(2)
    expect(parseOpenCodeMajorVersion(null)).toBeNull()
    expect(parseOpenCodeMajorVersion('3.0.0')).toBeNull()
    expect(parseOpenCodeMajorVersion('nightly')).toBeNull()
  })

  it('fails closed in buildOpenCodeHelperLaunch and acpLaunchInstructions on missing text or unknown version', async () => {
    const emptyFolder = async () => path.join(tempRoot, 'oc-test')
    const file = async () => path.join(tempRoot, 'oc-instr.md')
    const writeConfigDir = async () => {}
    const releaseDir = async () => {}
    await expect(
      buildOpenCodeHelperLaunch({
        text: '',
        version: '2.0.16',
        cwd: tempRoot,
        emptyFolder,
        file,
        writeConfigDir,
        releaseDir
      })
    ).rejects.toThrow(/instruction/i)
    await expect(
      buildOpenCodeHelperLaunch({
        text: 'Be helpful',
        version: null,
        cwd: tempRoot,
        emptyFolder,
        file,
        writeConfigDir,
        releaseDir
      })
    ).rejects.toThrow(/version/i)
    await expect(
      buildOpenCodeHelperLaunch({
        text: 'Be helpful',
        version: '3.0.0',
        cwd: tempRoot,
        emptyFolder,
        file,
        writeConfigDir,
        releaseDir
      })
    ).rejects.toThrow(/version/i)

    const oc1Spec = acpLaunchSpecFor('opencode')!
    const oc2Spec = acpLaunchSpecFor('opencode2')!

    await expect(
      acpLaunchInstructions(oc1Spec, tempRoot, {
        sessionId: 's1',
        text: null,
        env: {},
        cwd: tempRoot,
        version: '1.4.0'
      })
    ).rejects.toThrow(/instruction/i)
    await expect(
      acpLaunchInstructions(oc2Spec, tempRoot, {
        sessionId: 's2',
        text: '   ',
        env: {},
        cwd: tempRoot,
        version: '2.0.16'
      })
    ).rejects.toThrow(/instruction/i)
    await expect(
      acpLaunchInstructions(oc1Spec, tempRoot, {
        sessionId: 's3',
        text: 'Be helpful',
        env: {},
        cwd: tempRoot,
        version: null
      })
    ).rejects.toThrow(/version/i)
    await expect(
      acpLaunchInstructions(oc2Spec, tempRoot, {
        sessionId: 's4',
        text: 'Be helpful',
        env: {},
        cwd: tempRoot,
        version: '9.0.0'
      })
    ).rejects.toThrow(/version/i)

    // Succeeds for 1.x and 2.x with isolated config home and AGENTS.md written.
    pretendKeys(tempRoot, ['deepseek'], keyChat('deepseek/inventado'))
    const launchV2 = await acpLaunchInstructions(oc2Spec, tempRoot, {
      sessionId: 's5',
      text: 'Guide only',
      env: {},
      cwd: tempRoot,
      version: '2.0.16'
    })
    expect(launchV2?.env?.OPENCODE_CONFIG_DIR).toBeTruthy()
    expect(launchV2?.env?.OPENCODE_DISABLE_CLAUDE_CODE).toBe('1')
    expect(launchV2?.env?.OPENCODE_CONFIG_CONTENT).toContain(
      '"action":"*","resource":"*","effect":"deny"'
    )
    const agentsMdV2 = await readFile(
      path.join(launchV2!.env!.OPENCODE_CONFIG_DIR!, 'AGENTS.md'),
      'utf8'
    )
    expect(agentsMdV2.trim()).toBe('Guide only')

    const launchV1 = await acpLaunchInstructions(oc1Spec, tempRoot, {
      sessionId: 's6',
      text: 'Guide only',
      env: {},
      cwd: tempRoot,
      version: '1.4.0'
    })
    // 1.x reads plugins of every folder above, unless its settings folder is the conversation's own.
    expect(launchV1?.env?.OPENCODE_CONFIG_DIR).toBe(tempRoot)
    expect(launchV1?.env?.XDG_CONFIG_HOME).not.toBe(tempRoot)
    expect(launchV2?.env?.OPENCODE_CONFIG_DIR).not.toBe(tempRoot)
    expect(launchV1?.env?.OPENCODE_CONFIG_CONTENT).toContain('"*":"deny"')
    const { instructions } = JSON.parse(launchV1!.env!.OPENCODE_CONFIG_CONTENT!)
    expect(instructions).toHaveLength(1)
    expect((await readFile(instructions[0], 'utf8')).trim()).toBe('Guide only')
    await launchV2?.release?.()
    await launchV1?.release?.()
    forgetPretendKeys()
  })

  it('refuses permissions with nobody to answer, even under full-access, and disables Claude kept-bypass', async () => {
    const promptSpy = vi.fn()
    const readyChild = {
      status: 'ready',
      spec: { dialect: {} },
      turns: { acceptsRequests: true }
    }
    const handler = acpStructuredPermissionHandler(
      () => readyChild as never,
      { permission: 'full-access', launchArgsGrantFullAccess: true } as never,
      { handle: promptSpy } as never
    )
    const outcome = await handler(
      {
        sessionId: 'sess-1',
        toolCall: { toolCallId: 'tc-1', title: 'Run shell command', kind: 'execute' },
        options: [
          { optionId: 'allow', kind: 'allow_once', name: 'Allow' },
          { optionId: 'deny', kind: 'reject_once', name: 'Deny' }
        ]
      } as Parameters<typeof handler>[0],
      {} as never
    )
    expect(outcome).toEqual({ outcome: { outcome: 'selected', optionId: 'deny' } })
    expect(promptSpy).not.toHaveBeenCalled()

    const keptPermSrc = await readFile(
      path.resolve(import.meta.dirname, '../../claude/relay/claude-kept-permission.ts'),
      'utf8'
    )
    expect(keptPermSrc).toContain('Full access / bypassPermissions is disabled in Path of Newbie.')
  })
})

describe('Items 4, 5, 6, 7: Claude/Codex probes hardened, no extra args/hooks/plugins, and no local RPC/hook ports', () => {
  it('enforces Claude multi-layer locks (tools, disallowedTools, PreToolUse, no hooks/connectors, non-essential traffic off)', async () => {
    const options = claudeHelperOptions('s')
    expect(options.disallowedTools).toEqual([...CLAUDE_HELPER_DISALLOWED_TOOLS])
    expect(options.settingSources).toEqual([])
    expect(options.settings).toMatchObject({
      disableAllHooks: true,
      autoMemoryEnabled: false,
      disableClaudeAiConnectors: true,
      disableCommandPluginSources: true,
      disableSkillShellExecution: true
    })
    expect(CLAUDE_HELPER_ENV).toMatchObject({
      ENABLE_CLAUDEAI_MCP_SERVERS: 'false',
      CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1'
    })
    expect(CLAUDE_HELPER_PROBE_ARGS).toContain('--setting-sources')
    expect(CLAUDE_HELPER_PROBE_ARGS).toContain('--strict-mcp-config')

    // With no holder of the person's choice, nothing that touches the PC passes.
    for (const tool of ['Bash', 'Read', 'Write', 'Edit', 'Glob', 'Grep', 'WebFetch', 'mcp__x__y']) {
      expect(
        await claudeHelperToolCheck('s')(
          { hook_event_name: 'PreToolUse', tool_name: tool } as never,
          undefined,
          {} as never
        )
      ).toMatchObject({ hookSpecificOutput: { permissionDecision: 'deny' } })
    }

    // Background Claude runs strip user --settings / --mcp-config and enforce empty settingSources
    const bgArgs = claudeBackgroundArgs(true, [
      '--settings',
      'evil.json',
      '--mcp-config',
      'evil-mcp.json',
      '--add-dir',
      'C:\\'
    ])
    expect(bgArgs).toContain('--setting-sources')
    expect(bgArgs).toContain('--strict-mcp-config')
    expect(bgArgs).not.toContain('evil.json')
    expect(bgArgs).not.toContain('evil-mcp.json')
    expect(bgArgs).not.toContain('--add-dir')
  })

  it('disables Codex plugins, remote_plugin, and notify in every app-server spawn', () => {
    expect(CODEX_DISABLE_PLUGINS_ARGS).toEqual([
      '-c',
      'features.plugins=false',
      '-c',
      'features.remote_plugin=false',
      '-c',
      'notify=[]'
    ])
    const args = withCodexHelperProgramArgs(['app-server', '--listen', 'stdio://'])
    expect(args).toContain('features.plugins=false')
    expect(args).toContain('features.remote_plugin=false')
    expect(args).toContain('notify=[]')
    expect(args.indexOf('features.plugins=false')).toBeLessThan(args.indexOf('app-server'))
    // Idempotent when called twice
    expect(withCodexHelperProgramArgs(args)).toEqual(args)
  })

  it('keeps local RPC WebSocket, named pipe, and agent-hook HTTP server disabled in desktop startup', async () => {
    const runtimeLaunchSrc = await readFile(
      path.resolve(
        import.meta.dirname,
        '../../startup/runtime-startup/main-process-runtime-launch.ts'
      ),
      'utf8'
    )
    expect(runtimeLaunchSrc).toContain('enableWebSocket: false')
    expect(runtimeLaunchSrc).not.toMatch(/runtimeRpc\.start\s*\(/)

    const ptyStartupSrc = await readFile(
      path.resolve(import.meta.dirname, '../../startup/pty-startup/main-process-pty-startup.ts'),
      'utf8'
    )
    expect(ptyStartupSrc).not.toMatch(/agentHookServer\.start\s*\(/)
  })

  it('strips all personal API keys and cloud tokens from OpenCode, Claude, and Codex child environments', () => {
    const poisonedEnv: NodeJS.ProcessEnv = {
      PATH: 'C:\\Windows\\System32',
      HOME: tempRoot,
      USERPROFILE: tempRoot,
      TEMP: tempRoot,
      CLOUDFLARE_API_TOKEN: 'fake-cf-token',
      CLOUDFLARE_ACCOUNT_ID: 'fake-cf-account',
      ANTHROPIC_API_KEY: 'sk-ant-fake-real-key',
      ANTHROPIC_BASE_URL: 'https://api.anthropic.com',
      OPENAI_API_KEY: 'sk-openai-fake-key',
      GEMINI_API_KEY: 'fake-gemini-key',
      GOOGLE_API_KEY: 'fake-google-key',
      DEEPSEEK_API_KEY: 'fake-deepseek-key',
      OPENROUTER_API_KEY: 'fake-openrouter-key',
      XAI_API_KEY: 'fake-xai-key',
      AWS_ACCESS_KEY_ID: 'AKIAFAKE',
      AWS_SECRET_ACCESS_KEY: 'fake-aws-secret',
      GITHUB_TOKEN: 'ghp_fake',
      OPENCODE_API_KEY: 'fake-opencode-key',
      CLAUDE_CONFIG_DIR: path.join(tempRoot, 'claude-cfg'),
      CODEX_HOME: path.join(tempRoot, 'codex-home'),
      OPENCODE_CONFIG_DIR: path.join(tempRoot, 'oc-cfg')
    }

    const secretKeys = [
      'CLOUDFLARE_API_TOKEN',
      'CLOUDFLARE_ACCOUNT_ID',
      'ANTHROPIC_API_KEY',
      'OPENAI_API_KEY',
      'GEMINI_API_KEY',
      'GOOGLE_API_KEY',
      'DEEPSEEK_API_KEY',
      'OPENROUTER_API_KEY',
      'XAI_API_KEY',
      'AWS_ACCESS_KEY_ID',
      'AWS_SECRET_ACCESS_KEY',
      'GITHUB_TOKEN',
      'OPENCODE_API_KEY'
    ]

    // OpenCode via scrubOpenCodeAcpEnvironment + resolveProviderChildEnv
    const ocOverlay: Record<string, string> = {
      OPENCODE_CLIENT: 'acp',
      OPENCODE_CONFIG_DIR: path.join(tempRoot, 'oc-cfg'),
      OPENCODE_CONFIG_CONTENT: opencodeHelperConfig({ v2: true }),
      CLOUDFLARE_API_TOKEN: 'fake-cf-token'
    }
    const ocRemoved = scrubOpenCodeAcpEnvironment(ocOverlay, poisonedEnv, tempRoot)
    const ocChildEnv = resolveProviderChildEnv(
      { env: ocOverlay, envToDelete: ocRemoved },
      poisonedEnv
    )
    for (const secret of secretKeys) {
      expect(ocChildEnv[secret]).toBeUndefined()
    }
    expect(ocChildEnv.ANTHROPIC_BASE_URL).toBeUndefined()
    expect(ocChildEnv.OPENCODE_CLIENT).toBe('acp')
    expect(ocChildEnv.PATH).toBe('C:\\Windows\\System32')
    expect(JSON.parse(opencodeHelperConfig({ v2: true })).enabled_providers).toEqual(['opencode'])
    expect(JSON.parse(opencodeHelperConfig({ v2: false })).enabled_providers).toEqual(['opencode'])

    // Claude strips every personal key (including external ANTHROPIC_API_KEY)
    const claudeEnv = filterClaudeHelperEnv(poisonedEnv)
    for (const secret of secretKeys) {
      expect(claudeEnv[secret]).toBeUndefined()
    }
    expect(claudeEnv.ANTHROPIC_BASE_URL).toBeUndefined()
    expect(claudeEnv.CLAUDE_CONFIG_DIR).toBe(path.join(tempRoot, 'claude-cfg'))

    // A local address is no exception either: whatever listens there would get the conversation.
    const loopbackClaudeEnv = filterClaudeHelperEnv({
      ...poisonedEnv,
      ANTHROPIC_BASE_URL: 'http://127.0.0.1:18998',
      ANTHROPIC_API_KEY: 'falsa'
    })
    expect(loopbackClaudeEnv.ANTHROPIC_BASE_URL).toBeUndefined()
    expect(loopbackClaudeEnv.ANTHROPIC_API_KEY).toBeUndefined()

    // Codex strips every personal key (including OPENAI_API_KEY)
    const codexEnv = filterCodexHelperEnv(poisonedEnv)
    for (const secret of secretKeys) {
      expect(codexEnv[secret]).toBeUndefined()
    }
    expect(codexEnv.CODEX_HOME).toBe(path.join(tempRoot, 'codex-home'))
    expect(codexEnv.PATH).toBe('C:\\Windows\\System32')
  })
})
