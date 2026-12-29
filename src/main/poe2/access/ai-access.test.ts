import { linkSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { accessTold, AI_ACCESS_FILE, AiAccess, setAiAccess, setChatsOfAccess } from './ai-access'
import { assertAccessParams } from './access-params'
import { CodexChanges } from './codex-changes'
import type { AccessRequest } from './decide'
import { claudeHelperAsk, claudeHelperToolCheck } from '../ai/claude'
import { answerCodexAsk, codexAskOnlyOnce } from '../ai/codex-asks'
import { codexHelperTurn } from '../ai/codex'

let home = ''
let access: AiAccess
const chat: { provider: string; permissionMode: unknown } = {
  provider: 'claude',
  permissionMode: 'ask'
}
const at = (place: string) => join(home, place)

function open(): AiAccess {
  return new AiAccess({
    userDataDir: at('app'),
    places: { homes: [home], appData: at('app'), env: { USERPROFILE: home } },
    cwd: () => at('app/floating-workspace')
  })
}

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), 'poe2-access-'))
  mkdirSync(at('app/floating-workspace'), { recursive: true })
  mkdirSync(at('Documents/guides'), { recursive: true })
  access = open()
  access.told(['full-access', 'free-model'])
  Object.assign(chat, { provider: 'claude', permissionMode: 'ask' })
  setAiAccess(access)
  setChatsOfAccess(() => chat)
})
afterEach(() => {
  setAiAccess(null)
  setChatsOfAccess(() => null)
  rmSync(home, { recursive: true, force: true })
})

const does = (request: AccessRequest): string => access.decide(chat, request).does
const run = (command: string): AccessRequest => ({ kind: 'run', command })
const read = (place: string): AccessRequest => ({ kind: 'read', paths: [at(place)] })

describe('what the AI may do', () => {
  it.each([
    ['ask', ['ask', 'ask', 'ask', 'ask', 'ask', 'ask', 'ask']],
    ['accept-edits', ['ask', 'allow', 'ask', 'ask', 'ask', 'ask', 'ask']],
    ['auto', ['allow', 'allow', 'ask', 'allow', 'ask', 'allow', 'ask']],
    ['full-access', ['allow', 'allow', 'allow', 'allow', 'allow', 'allow', 'allow']],
    // Orca's "own" and anything unknown are no mode here.
    ['own', ['ask', 'ask', 'ask', 'ask', 'ask', 'ask', 'ask']]
  ])('in %s', (mode, expected) => {
    chat.permissionMode = mode
    expect(
      [
        read('Documents/notes.txt'),
        { kind: 'edit', paths: [at('Documents/notes.txt')] } as const,
        { kind: 'edit', paths: [at('Documents/run.bat')] } as const,
        run(`ls ${at('Documents')}`),
        run('winget install something'),
        { kind: 'web', url: 'https://poe2db.tw/us/Fireball' } as const,
        { kind: 'web', url: 'https://example.com/what-it-read' } as const
      ].map(does)
    ).toEqual(expected)
  })

  it.each(['ask', 'accept-edits', 'auto', 'full-access'])(
    'keeps logins, keys, the game account and the app closed in %s',
    (mode) => {
      chat.permissionMode = mode
      symlinkSync(home, at('Documents/guides/link'), 'junction')
      mkdirSync(at('.ssh'))
      access.setFreeFolders([home])
      const closed: AccessRequest[] = [
        ...[
          '.claude/.credentials.json',
          '.codex/auth.json',
          '.ssh/known_hosts',
          'Documents/guides/link/.ssh/known_hosts',
          'Documents/../.ssh/known_hosts',
          '.config/google-chrome/Default/Cookies',
          'AppData/Local/Google/Chrome/User Data/Default/Login Data',
          'AppData/Roaming/Mozilla/Firefox/Profiles/x/logins.json',
          'Documents/My Games/Path of Exile 2/poe2_production_Config.ini',
          'Documents/Path of Building (PoE2)/Settings.xml',
          'app/ai-access.json',
          'app/anything'
        ].flatMap((place) => [read(place), { kind: 'edit', paths: [at(place)] } as const]),
        { kind: 'search', paths: [home], contents: true },
        { kind: 'read', paths: ['~/.ssh/config'] },
        { kind: 'web', url: 'file:///etc/passwd' },
        run('cat ~/.ssh/config'),
        run('cat "$HOME/.s"sh/config'),
        run('type %USERPROFILE%\\.codex\\auth.json'),
        run('Get-Content $env:USERPROFILE\\.claude\\.credentials.json'),
        run(`cat ${at('app/ai-access.json')}`),
        { kind: 'run', command: 'cat known_hosts', from: at('.ssh') },
        { kind: 'run', command: 'cat ../.ssh/config', from: at('Documents') }
      ]
      expect(closed.filter((request) => does(request) !== 'deny')).toEqual([])
    }
  )

  it('asks before a command that could open files it does not name', () => {
    chat.permissionMode = 'auto'
    for (const command of [
      'cat ~/.s*/*',
      'grep -r token ~',
      'Get-ChildItem ~ -Recurse | Get-Content',
      'ls; rm -rf ~/Documents',
      'ls $(whoami)',
      'echo x > ~/Documents/a.txt',
      'cat //other-pc/share/x'
    ]) {
      expect([command, does(run(command))]).not.toEqual([command, 'allow'])
    }
  })

  it('reads the free folders without asking, and nothing beside them', () => {
    mkdirSync(at('Private'))
    symlinkSync(at('Private'), at('Documents/guides/out'), 'junction')
    access.setFreeFolders([at('Documents/guides')])
    expect(
      ['Documents/guides/a.txt', 'Documents/guides-2/a.txt', 'Documents/guides/out/a.txt'].map(
        (place) => does(read(place))
      )
    ).toEqual(['allow', 'ask', 'ask'])
    expect(does({ kind: 'edit', paths: [at('Documents/guides/a.txt')] })).toBe('ask')
  })

  it('is not taken in by a link to what is not there yet, nor by a second name', () => {
    chat.permissionMode = 'full-access'
    symlinkSync(at('.gnupg'), at('Documents/guides/soon'), 'junction')
    expect(does({ kind: 'edit', paths: [at('Documents/guides/soon/x')] })).toBe('deny')
    writeFileSync(at('Documents/a.txt'), 'x')
    expect(does(read('Documents/a.txt'))).toBe('allow')
    linkSync(at('Documents/a.txt'), at('Documents/b.txt'))
    expect(does(read('Documents/b.txt'))).toBe('deny')
  })

  it('searches inside a folder only when nothing private is anywhere under it', () => {
    chat.permissionMode = 'full-access'
    const search = (): string => does({ kind: 'search', paths: [at('Documents')], contents: true })
    expect(search()).toBe('allow')
    mkdirSync(at('Documents/My Games/Path of Exile 2'), { recursive: true })
    writeFileSync(at('Documents/My Games/Path of Exile 2/poe2_production_Config.ini'), 'x')
    expect(search()).toBe('deny')
  })

  it('never looks at another PC, which would already sign in to it', () => {
    const start = Date.now()
    for (const mode of ['auto', 'full-access']) {
      chat.permissionMode = mode
      expect(does({ kind: 'read', paths: ['//10.255.255.1/x/y'] })).toBe(
        process.platform === 'win32' ? 'deny' : 'allow'
      )
      does(run('dir \\\\10.255.255.1\\x\\y'))
    }
    expect(Date.now() - start).toBeLessThan(2000)
  })

  it('asks for a file nobody named, even in full access', () => {
    chat.permissionMode = 'full-access'
    expect(does({ kind: 'edit', paths: [] })).toBe('ask')
  })

  it('has no full access before its warning, even written in the file or in the chat', () => {
    writeFileSync(at(`app/${AI_ACCESS_FILE}`), '{"newChatMode":"full-access"}')
    access = open()
    setAiAccess(access)
    chat.permissionMode = 'full-access'
    expect(access.state().newChatMode).toBe('ask')
    expect(does(run('anything'))).toBe('ask')
    expect(() => access.setNewChatMode('full-access')).toThrow()
    const pick = { key: 'permissionMode', value: 'full-access' }
    expect(() => assertAccessParams('agentSession.setOption', pick)).toThrow()
    const create = { options: { permissionMode: 'full-access' } }
    expect(() => assertAccessParams('agentSession.create', create)).toThrow()
    access.told(['full-access'])
    assertAccessParams('agentSession.setOption', pick)
    assertAccessParams('agentSession.create', create)
    access.setNewChatMode('full-access')
    expect(open().state().newChatMode).toBe('full-access')
  })

  it('lets the window change only its own options of a chat, to values it knows', () => {
    for (const params of [
      { key: 'model', value: '--x' },
      { key: 'effort', value: 'x' },
      { key: 'fastMode', value: 'x' },
      { key: 'fastMode', value: true },
      { key: 'personality', value: 'x' },
      { key: 'permissionMode', value: 'own' },
      { key: 'permissionMode', value: null }
    ]) {
      expect(() => assertAccessParams('agentSession.setOption', params)).toThrow()
    }
  })

  it('gives the free AI no paid model and no other AI, by any request', () => {
    chat.provider = 'opencode'
    const options = { model: 'opencode/claude-opus-5-6' }
    const pick = { key: 'model', value: options.model }
    expect(() => assertAccessParams('agentSession.setOption', pick)).toThrow()
    expect(() => assertAccessParams('agentSession.send', { options })).toThrow()
    expect(() => assertAccessParams('agentSession.send', { selection: options })).toThrow()
    const targetSelection = { agent: 'claude' }
    expect(() => assertAccessParams('agentSession.send', { targetSelection })).toThrow()
    expect(() =>
      assertAccessParams('agentSession.create', { agent: 'opencode', options })
    ).toThrow()
    const free = { model: 'opencode/big-pickle' }
    assertAccessParams('agentSession.send', { options: free, selection: free })
    assertAccessParams('agentSession.create', { agent: 'opencode', options: free })
  })

  it('opens nothing by itself to the free AI, whatever mode its record says', () => {
    access.told(['full-access', 'free-model'])
    chat.permissionMode = 'full-access'
    expect(does(read('Documents/a.txt'))).toBe('allow')
    expect(accessTold('s')).toContain('Full access')
    chat.provider = 'opencode'
    expect(does(read('Documents/a.txt'))).toBe('ask')
    expect(accessTold('s')).toBeNull()
  })
})

describe('each AI goes through it', () => {
  const claude = async (tool_name: string, tool_input: unknown) => {
    const answer = await claudeHelperToolCheck('s')(
      // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the check reads only these.
      { hook_event_name: 'PreToolUse', tool_name, tool_input, cwd: home } as never,
      undefined,
      { signal: new AbortController().signal }
    )
    return 'hookSpecificOutput' in answer && answer.hookSpecificOutput
  }

  it('Claude', async () => {
    const note = { file_path: at('Documents/a.txt') }
    expect(await claude('Write', note)).toMatchObject({ permissionDecision: 'ask' })
    chat.permissionMode = 'accept-edits'
    expect(await claude('Write', note)).toMatchObject({ permissionDecision: 'allow' })
    // Claude's own doubt still reaches the person, unless they gave full access.
    expect(claudeHelperAsk('s', 'Write', note)).toBe('ask')
    chat.permissionMode = 'full-access'
    expect(claudeHelperAsk('s', 'Write', note)).toBe('allow')
    expect(await claude('Bash', { command: 'cat ~/.ssh/x' })).toMatchObject({
      permissionDecision: 'deny',
      permissionDecisionReason: expect.stringContaining('never lets the AI reach logins')
    })
    for (const tool of ['Task', 'Skill', 'mcp__any__tool']) {
      expect(await claude(tool, {})).toMatchObject({ permissionDecision: 'deny' })
    }
  })

  it('Codex, whose question about a file change does not name the file', () => {
    const changes = new CodexChanges()
    const ask = (method: string, params: unknown) =>
      answerCodexAsk('s', { method, params }, changes)
    changes.note('item/started', {
      item: { type: 'fileChange', id: 'good', changes: [{ path: at('Documents/a.txt') }] }
    })
    changes.note('item/started', {
      item: {
        type: 'fileChange',
        id: 'moved',
        changes: [{ path: at('Documents/a.txt'), kind: { move_path: at('.ssh/config') } }]
      }
    })
    const change = 'item/fileChange/requestApproval'
    const command = 'item/commandExecution/requestApproval'
    expect(ask(change, { itemId: 'good' })).toBeNull()
    chat.permissionMode = 'accept-edits'
    expect(ask(change, { itemId: 'good' })).toEqual({ decision: 'accept' })
    expect(ask(change, { itemId: 'moved' })).toMatchObject({ decision: 'decline' })
    expect(ask(change, { itemId: 'unknown' })).toBeNull()
    expect(ask(command, { command: "bash -lc 'touch x'" })).toBeNull()
    chat.permissionMode = 'full-access'
    expect(ask(command, { command: "bash -lc 'touch x'" })).toEqual({ decision: 'accept' })
    expect(ask(command, { command: "bash -lc 'cat ~/.ssh/config'" })).toEqual({
      decision: 'decline',
      why: expect.stringContaining('".ssh"')
    })
    // Anything but "untrusted" lets Codex act without a word to the app.
    expect(codexHelperTurn()).toMatchObject({
      approvalPolicy: 'untrusted',
      approvalsReviewer: 'user'
    })
    expect(
      codexAskOnlyOnce({ params: { availableDecisions: ['accept', 'acceptForSession'] } }).params
    ).toEqual({ availableDecisions: ['accept', 'decline'] })
  })
})
