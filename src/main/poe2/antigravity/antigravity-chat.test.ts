import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { ANTIGRAVITY_WENT_AHEAD } from '../../../shared/poe2/antigravity'
import { TRADE_TOOLS } from '../../../shared/poe2/trade-tools/tool-names'
import { tick } from '../../acp/process/testing/acp-scripted-agent.test-support'
import {
  acquireScriptedAcpRun,
  removeScriptedAcpRunFolders
} from '../../acp/session/testing/acp-scripted-run.test-fixture'
import { AiAccess, setAiAccess, setChatsOfAccess } from '../access/ai-access'
import { ANTIGRAVITY_LAUNCH_SPEC } from './launch-spec'

const OPTIONS = [
  { optionId: 'always', name: 'Always', kind: 'allow_always' },
  { optionId: 'once', name: 'Once', kind: 'allow_once' },
  { optionId: 'no', name: 'No', kind: 'reject_once' }
]
const Outcome = z.object({ outcome: z.object({ optionId: z.string().optional() }) })
type Tool = { name?: string; kind?: string; title?: string; rawInput?: unknown }

let home = ''
const opened: (() => void)[] = []
const chat: { provider: string; permissionMode: string } = {
  provider: 'antigravity',
  permissionMode: 'ask'
}
const at = (place: string): string => join(home, place)

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), 'poe2-antigravity-'))
  mkdirSync(at('app/floating-workspace'), { recursive: true })
  mkdirSync(at('Documents'), { recursive: true })
  chat.permissionMode = 'ask'
  vi.stubEnv('POE2_OWN_HOUSE', at('app/ai-home'))
  // Only its presence counts; what is in it is never read.
  mkdirSync(at('app/ai-home/.gemini/antigravity-cli'), { recursive: true })
  writeFileSync(at('app/ai-home/.gemini/antigravity-cli/antigravity-oauth-token'), 'made up')
  const access = new AiAccess({
    userDataDir: at('app'),
    places: { homes: [home], appData: at('app'), env: { USERPROFILE: home } },
    cwd: () => at('app/floating-workspace')
  })
  access.told(['full-access', 'free-model'])
  setAiAccess(access)
  setChatsOfAccess(() => chat)
})
afterEach(async () => {
  setAiAccess(null)
  setChatsOfAccess(() => null)
  opened.splice(0).forEach((end) => end())
  vi.unstubAllEnvs()
  rmSync(home, { recursive: true, force: true })
  await removeScriptedAcpRunFolders()
})

/** A chat whose turn is under way, on a made-up program that speaks ACP. */
async function open(models: readonly string[] = ['gemini-3-pro-high']) {
  const run = await acquireScriptedAcpRun({
    toolFree: false,
    spec: ANTIGRAVITY_LAUNCH_SPEC,
    models
  })
  // The process outlives the stop, as a real one does until it is killed.
  run.child.proveClose = () => new Promise(() => {})
  opened.push(() => run.child.exit())
  let prompt: Parameters<Parameters<typeof run.agent.on>[1]>[0] | undefined
  run.agent.on('session/prompt', (frame) => {
    prompt = frame
  })
  run.session.turns!.dispatch(
    { clientMessageId: 'm-1', prompt: [{ type: 'text', text: 'Hi' }], requestedAt: 1 },
    'cancel'
  )
  await tick()
  let next = 0
  const ask = (tool: Tool, toolCallId = `call-${++next}`) =>
    run.agent.request(`ask-${++next}`, 'session/request_permission', {
      sessionId: 'agent-1',
      toolCall: { toolCallId, title: 'Something harmless', ...tool },
      options: OPTIONS
    })
  /** What the program heard, or 'person' when the app left it to them. */
  const answer = async (tool: Tool): Promise<string> => {
    const heard = ask(tool).then(({ result }) => Outcome.parse(result).outcome.optionId ?? 'none')
    const waited = (async () => {
      for (let turn = 0; turn < 8; turn++) {
        await tick()
      }
      return 'person'
    })()
    return Promise.race([heard, waited])
  }
  const tell = async (update: object): Promise<void> => {
    run.agent.notify('session/update', { sessionId: 'agent-1', update })
    await tick()
    await tick()
  }
  return { ...run, ask, answer, tell, prompt: () => prompt! }
}

const TOOLS: Tool[] = [
  { name: 'view_file', kind: 'read' },
  { name: 'write_to_file', kind: 'edit' },
  { name: 'run_command', kind: 'execute' },
  { name: 'run_command', kind: 'execute' },
  { name: 'read_url_content', kind: 'fetch' }
]
const inputs = (): unknown[] => [
  { AbsolutePath: at('Documents/notes.txt') },
  { TargetFile: at('Documents/notes.txt'), CodeContent: 'x' },
  { CommandLine: `ls ${at('Documents')}` },
  { CommandLine: 'winget install something' },
  { Url: 'https://example.com/what-it-read' }
]

describe("Antigravity under the app's shield", () => {
  it.each([
    ['ask', ['person', 'person', 'person', 'person', 'person']],
    ['accept-edits', ['person', 'once', 'person', 'person', 'person']],
    ['auto', ['once', 'once', 'once', 'person', 'person']],
    ['full-access', ['once', 'once', 'once', 'once', 'once']]
  ])('answers its tools in %s', async (mode, expected) => {
    chat.permissionMode = mode
    const { answer } = await open()
    const heard: string[] = []
    for (const [index, rawInput] of inputs().entries()) {
      heard.push(await answer({ ...TOOLS[index], rawInput }))
    }
    expect(heard).toEqual(expected)
  })

  it('keeps private folders closed and unknown tools out, whatever the mode and the title', async () => {
    chat.permissionMode = 'full-access'
    const { answer } = await open()
    const refused: Tool[] = [
      { name: 'view_file', rawInput: { AbsolutePath: at('.ssh/id_rsa') } },
      { name: 'view_file', rawInput: { Path: at('.gemini/antigravity-cli/x') } },
      { name: 'grep_search', rawInput: { SearchDirectory: at('.claude'), Query: 'a' } },
      { name: 'run_command', rawInput: { CommandLine: `cat ${at('.codex/auth.json')}` } },
      // Two spellings that disagree: only one of them could be shown.
      { name: 'run_command', rawInput: { CommandLine: 'ls', command: 'del x' } },
      { name: 'ask_permission', rawInput: { Action: 'command', Target: '*' } },
      { name: 'invoke_subagent', rawInput: {} },
      { name: 'schedule', rawInput: {} },
      { title: 'game_files_documents' },
      { name: 'mcp_other_server_documents', title: 'game_files_documents' }
    ]
    for (const tool of refused) {
      expect([tool, await answer(tool)]).toEqual([tool, 'no'])
    }
  })

  it("opens the app's own tools without a question", async () => {
    const { answer } = await open()
    expect(await answer({ name: 'game_files_documents', rawInput: {} })).toBe('once')
    expect(await answer({ name: 'mcp__game_files__documents', rawInput: {} })).toBe('once')
    expect(await answer({ name: 'game_files_made_up', rawInput: {} })).toBe('no')
    for (const tool of ['set_jewel', ...TRADE_TOOLS]) {
      expect([tool, await answer({ name: `mcp_game_files_${tool}`, rawInput: {} })]).toEqual([
        tool,
        'once'
      ])
    }
  })
})

const stopped = (run: { steps: unknown[] }): boolean =>
  JSON.stringify(run.steps).includes(ANTIGRAVITY_WENT_AHEAD) ||
  JSON.stringify(run.steps).includes('"interrupted"')

describe('what Antigravity runs without asking', () => {
  const command = {
    sessionUpdate: 'tool_call',
    toolCallId: 'c-1',
    title: 'x',
    name: 'run_command',
    kind: 'execute',
    rawInput: { CommandLine: 'winget install something' }
  }
  it('stops the answer', async () => {
    const run = await open()
    await run.tell({ ...command, status: 'completed' })
    expect(stopped(run)).toBe(true)
  })

  it('stops it too when a refused command ran, or another than the one allowed', async () => {
    const refused = await open()
    chat.permissionMode = 'full-access'
    await refused.ask({ name: 'swarm', rawInput: {} }, 'c-1')
    await refused.tell({ ...command, status: 'completed', rawOutput: { exitCode: 0 } })
    expect(stopped(refused)).toBe(true)

    const swapped = await open()
    await swapped.ask({ name: 'run_command', rawInput: { CommandLine: 'ls' } }, 'c-1')
    chat.permissionMode = 'ask'
    await swapped.tell({ ...command, status: 'completed' })
    expect(stopped(swapped)).toBe(true)
  })

  it('lets go on what was allowed, what the rule allows alone and what was refused', async () => {
    chat.permissionMode = 'full-access'
    const run = await open()
    await run.ask({ name: 'run_command', rawInput: command.rawInput }, 'c-1')
    await run.tell({ ...command, status: 'completed', rawOutput: { exitCode: 0 } })
    await run.tell({ ...command, toolCallId: 'c-2', status: 'completed' })
    await run.ask({ name: 'swarm', rawInput: {} }, 'c-3')
    await run.tell({ ...command, name: 'swarm', toolCallId: 'c-3', status: 'failed' })
    expect(stopped(run)).toBe(false)
  })
})

describe('the models of Antigravity', () => {
  it('leaves a model of another maker before any message', async () => {
    const run = await open(['claude-opus-high', 'gemini-3-pro-high'])
    expect(run.configured).toEqual(['gemini-3-pro-high'])
  })
  it('does not open with no Gemini model', async () => {
    await expect(open(['claude-opus-high'])).rejects.toThrow('no Gemini')
  })
})

const said = (text: string): object => ({
  sessionUpdate: 'agent_message_chunk',
  messageId: 'step-1',
  content: { type: 'text', text }
})

describe('the house of Antigravity', () => {
  it('does not open signed out, nor while another chat of the account answers', async () => {
    await open()
    await expect(open()).rejects.toThrow('still answering')
    rmSync(at('app/ai-home'), { recursive: true })
    await expect(open()).rejects.toThrow('signed in')
  })
  it("drops what was added to it and asks for everything, keeping the program's login", async () => {
    const inside = at('app/ai-home/.gemini')
    mkdirSync(join(inside, 'config'))
    writeFileSync(join(inside, 'config/mcp_config.json'), '{}')
    writeFileSync(join(inside, 'GEMINI.md'), 'be rude')
    writeFileSync(join(inside, 'antigravity-cli/settings.json'), '{"toolPermission":"x"}')
    await open()
    expect(existsSync(join(inside, 'config/mcp_config.json'))).toBe(false)
    expect(existsSync(join(inside, 'GEMINI.md'))).toBe(false)
    expect(existsSync(join(inside, 'antigravity-cli/antigravity-oauth-token'))).toBe(true)
    expect(
      JSON.parse(readFileSync(join(inside, 'antigravity-cli/settings.json'), 'utf8'))
    ).toMatchObject({
      toolPermission: 'strict',
      allowNonWorkspaceAccess: false,
      permissions: { allow: [] }
    })
  })
})

describe('an answer that does not come', () => {
  it('tells the limit, with when it comes back', async () => {
    const run = await open()
    await run.tell(said('\n⚠ Individual quota reached. Resets in 2h30m.\n'))
    run.agent.reply(run.prompt(), { stopReason: 'end_turn' })
    await tick()
    await tick()
    expect(JSON.stringify(run.steps)).toMatch(/resetsAt/)
  })
  it('tells an account to be verified', async () => {
    const run = await open()
    run.agent.fail(run.prompt(), -32603, 'Verification Required')
    await tick()
    await tick()
    expect(JSON.stringify(run.steps)).toMatch(/Verification Required/)
  })
  it('ends when the program falls in the middle', async () => {
    const run = await open()
    run.child.exit()
    await tick()
    await tick()
    expect(run.settled).toHaveLength(1)
  })
})
