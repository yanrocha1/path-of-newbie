import { EventEmitter } from 'node:events'
import { PassThrough } from 'node:stream'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { POE2_SIGN_IN_CHANNELS } from '../../../shared/poe2/sign-in'
import type { ClaudeAccountService } from '../../claude-accounts/service'
import type { CodexAccountService } from '../../codex-accounts/service'
import type { BrowserLogin } from './sign-in-program'

const outside = vi.hoisted(() => ({
  handlers: new Map<string, (event: unknown, ...rest: unknown[]) => unknown>(),
  send: vi.fn(),
  copy: vi.fn(),
  open: vi.fn(async (_url: string) => {}),
  spawn: vi.fn()
}))

vi.mock('electron', () => ({
  app: { once: vi.fn() },
  BrowserWindow: {
    getAllWindows: () => [
      { isDestroyed: () => false, webContents: { isDestroyed: () => false, send: outside.send } }
    ]
  },
  clipboard: { writeText: outside.copy },
  ipcMain: {
    handle: (channel: string, run: (event: unknown) => unknown) =>
      outside.handlers.set(channel, run)
  }
}))
vi.mock('@orca/process-host', () => ({ spawnProcess: outside.spawn }))
// Where the programs are has its own test; here nothing of this PC is read.
vi.mock('../../native-chat/agent-launch/structured-agent-command-resolution', () => ({
  resolveStructuredAgentCommandAsync: async (ai: string) => ({ command: `${ai}-de-mentira` }),
  resolveAgainAfterRefreshOnMissingProgram: (look: () => unknown) => look()
}))
vi.mock('../../runtime/agent-session/environment/structured-agent-shell-environment', () => ({
  resolveHostAgentBaseEnvironment: async () => ({ PATH: 'C:\\mentira' }),
  refreshHostAgentBaseEnvironmentAfterMiss: async () => null
}))
vi.mock('../../ipc/renderer-requests/app-restart-request', () => ({
  isOrcaAppWindowRenderer: () => true
}))
vi.mock('../../pty/process-retirement/windows-process-tree-kill', () => ({
  terminateWindowsProcessTree: async () => true
}))
vi.mock('./account-keepers', () => {
  const keeper = () => ({ tidy: async () => {} })
  return { claudeKeeper: keeper, codexKeeper: keeper }
})
vi.mock('./unfinished-sign-in', () => ({ noteUnfinishedSignIn: vi.fn() }))
// The person's browser never opens from a test.
vi.mock('./open-in-browser', () => ({ openInBrowser: outside.open }))

const { registerPoe2SignIn } = await import('./sign-in-ipc')

const CLAUDE = 'https://claude.com/cai/oauth/authorize?state=c'
const CODEX = 'https://auth.openai.com/oauth/authorize?state=o'

function fakeProgram() {
  const child = Object.assign(new EventEmitter(), {
    stdin: new PassThrough(),
    stdout: new PassThrough(),
    stderr: new PassThrough(),
    pid: 1,
    exitCode: null,
    kill: vi.fn()
  })
  child.stdin.on('finish', () => child.emit('close', 0))
  return { child, say: (line: object) => void child.stdout.write(`${JSON.stringify(line)}\n`) }
}

const call = (channel: keyof typeof POE2_SIGN_IN_CHANNELS, ...rest: unknown[]): unknown =>
  outside.handlers.get(POE2_SIGN_IN_CHANNELS[channel])!({ sender: {} }, ...rest)

function begin(login: BrowserLogin | null, program: ReturnType<typeof fakeProgram>) {
  outside.spawn.mockReturnValueOnce(program.child)
  let cancel: (() => boolean) | null = null
  const ended = login!('C:\\casa', (next) => {
    cancel = next
  })
  ended.catch(() => {})
  return { ended, cancel: () => cancel?.() }
}

describe.runIf(process.platform === 'win32')('two sign-ins at once', () => {
  const claudeAccounts = { browserLogin: null as BrowserLogin | null }
  const codexAccounts = { browserLogin: null as BrowserLogin | null }

  beforeEach(() => {
    vi.clearAllMocks()
    registerPoe2SignIn(
      claudeAccounts as unknown as ClaudeAccountService,
      codexAccounts as unknown as CodexAccountService,
      { getSettings: vi.fn() }
    )
  })

  async function openClaude() {
    const program = fakeProgram()
    const login = begin(claudeAccounts.browserLogin, program)
    program.say({
      type: 'control_response',
      response: { subtype: 'success', request_id: 'page', response: { automaticUrl: CLAUDE } }
    })
    await vi.waitFor(() => expect(call('current', 'claude')).not.toBeNull())
    return login
  }

  async function openCodex() {
    const program = fakeProgram()
    const login = begin(codexAccounts.browserLogin, program)
    program.say({ id: 2, result: { loginId: 'a', authUrl: CODEX } })
    await vi.waitFor(() => expect(call('current', 'codex')).not.toBeNull())
    return login
  }

  it('shows nothing of Claude in a ChatGPT sign-in that is only starting', async () => {
    await openClaude()
    begin(codexAccounts.browserLogin, fakeProgram())
    expect(call('current', 'codex')).toBeNull()
    outside.open.mockClear()
    call('openAgain', 'codex')
    call('copyLink', 'codex')
    expect(outside.open).not.toHaveBeenCalled()
    expect(outside.copy).not.toHaveBeenCalled()
  })

  it('opens and copies each one its own address', async () => {
    await openClaude()
    await openCodex()
    outside.open.mockClear()
    call('openAgain', 'claude')
    call('openAgain', 'codex')
    expect(outside.open.mock.calls).toEqual([[CLAUDE], [CODEX]])
    call('copyLink', 'codex')
    call('copyLink', 'claude')
    expect(outside.copy.mock.calls).toEqual([[CODEX], [CLAUDE]])
  })

  it('keeps the other one when one is cancelled', async () => {
    await openClaude()
    const codex = await openCodex()
    outside.send.mockClear()
    codex.cancel()
    await expect(codex.ended).rejects.toThrow('cancelled')
    expect(call('current', 'codex')).toBeNull()
    expect(call('current', 'claude')).toEqual({ code: 'automatic' })
    expect(outside.send.mock.calls).toEqual([[POE2_SIGN_IN_CHANNELS.changed, 'codex', null]])
  })

  it('refuses an AI it does not know', () => {
    expect(() => call('openAgain', 'outra')).toThrow('Unknown sign-in provider')
  })

  it('does not log the address when the browser fails', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    outside.open.mockRejectedValueOnce(new Error(`failed to open ${CLAUDE}`))
    await openClaude()
    await vi.waitFor(() => expect(warn).toHaveBeenCalled())
    expect(warn.mock.calls).toEqual([['[poe2] the browser did not open']])
    warn.mockRestore()
  })
})
