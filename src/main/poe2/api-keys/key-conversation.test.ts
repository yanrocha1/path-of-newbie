// A whole conversation on a key: the app's own launch, cut and tools, with a stand-in for OpenCode
// and for the company, both on this computer.
import {
  copyFileSync,
  linkSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync
} from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest'
import { agentSessionProviderHandleKey } from '../../../shared/agent-session/lifecycle/provider-handles/agent-session-provider-handle-encoding'
import { acpLaunchSpecFor } from '../../acp/launch/acp-launch-registry'
import { acpStructuredAgentDefinition } from '../../acp/session/acp-structured-agent-definitions'
import { AcpStructuredSessionAdapter } from '../../acp/session/acp-structured-session-adapter'
import type { StructuredAgentSessionHost } from '../../native-chat/agent-session-wire/host/structured-agent-session-host'
import { HOST_TEST_SESSION } from '../../native-chat/agent-session-wire/host/testing/structured-agent-session-host-test-data.test-fixture'
import { createQueuedMessageTestRig } from '../../native-chat/agent-session-wire/host/testing/structured-agent-session-queued-message-rig.test-fixture'
import { StructuredAgentRegistry } from '../../native-chat/agent-session-wire/providers/structured-agent-registry'
import { StructuredAgentSessionAdapterRouter } from '../../native-chat/agent-session-wire/providers/structured-agent-session-adapter-router'
import { createOpenCodeAcpConnection } from '../../opencode/acp/opencode-acp-connection'
import { AiAccess, setAiAccess, setChatsOfAccess } from '../access/ai-access'
import { withOpenCodeDoor } from '../game-files/opencode-door'
import { stopPcTools } from '../pc-tools/pc-tools'
import { withKeyOf } from './key-launch'
import { spendOf } from './key-spend'
import { closeKeyStatesOf, KEY_STATE_FOLDER } from './key-state'
import { OFFICIAL_ADDRESSES } from './official-addresses'
import { forgetPretendKeys, keyChat, PRETEND_KEYS, pretendKeys } from './pretend-keys.test-support'

type Reply = { status: number; body: unknown; afterMs?: number }

const says = (content: string): Reply => ({
  status: 200,
  body: { choices: [{ message: { role: 'assistant', content } }], usage: { total_tokens: 321 } }
})
const refuses = (status: number, message: string): Reply => ({
  status,
  body: { error: { message } }
})

const LIST = process.platform === 'win32' ? 'Get-ChildItem Env: | Out-String' : 'env'
let home = ''
let company: Server
let local = ''
let replies: Reply[] = []
let received: { key: string | undefined; body: string }[] = []
let close = async (): Promise<void> => {}
const logged: unknown[] = []

beforeAll(async () => {
  company = createServer(async (request, response) => {
    let body = ''
    for await (const part of request) {
      body += String(part)
    }
    received.push({ key: request.headers.authorization, body })
    const reply = replies.shift() ?? refuses(500, 'Nothing left to say')
    setTimeout(() => {
      response
        .writeHead(reply.status, { 'content-type': 'application/json' })
        .end(JSON.stringify(reply.body))
    }, reply.afterMs ?? 0)
  })
  await new Promise<void>((resolve) => company.listen(0, '127.0.0.1', resolve))
  local = `http://127.0.0.1:${(company.address() as AddressInfo).port}`
})
afterAll(() => company.close())

afterEach(async () => {
  await close()
  close = async () => {}
  stopPcTools(HOST_TEST_SESSION)
  setAiAccess(null)
  forgetPretendKeys()
  vi.unstubAllEnvs()
  rmSync(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 })
})

/** One question to the AI of the key; `rows` is all the app wrote down of the conversation. */
async function ask(...answers: Reply[]) {
  home = mkdtempSync(join(tmpdir(), 'poe2-chave-'))
  replies = answers
  received = []
  logged.length = 0
  // Neither the app nor the program looks at the real person's folder.
  vi.stubEnv('HOME', home)
  vi.stubEnv('USERPROFILE', home)
  vi.stubEnv('XDG_DATA_HOME', join(home, 'data'))
  const bin = join(home, 'bin')
  const cwd = join(home, 'app', 'companion')
  mkdirSync(bin)
  mkdirSync(cwd, { recursive: true })
  const program = join(bin, process.platform === 'win32' ? 'opencode2.exe' : 'opencode2')
  try {
    linkSync(process.execPath, program)
  } catch {
    copyFileSync(process.execPath, program)
  }
  const script = join(bin, 'pretend-opencode.mjs')
  copyFileSync(join(import.meta.dirname, '__fixtures__', 'pretend-opencode.mjs'), script)
  writeFileSync(join(bin, 'provider.json'), JSON.stringify({ official: OFFICIAL_ADDRESSES, local }))
  const access = new AiAccess({
    userDataDir: join(home, 'app'),
    places: { homes: [home], appData: join(home, 'app'), env: { USERPROFILE: home } },
    cwd: () => cwd
  })
  access.told(['full-access'])
  setAiAccess(access)
  pretendKeys(
    join(home, 'app'),
    ['deepseek', 'openrouter'],
    keyChat('deepseek/pretend', 'full-access')
  )

  const spec = acpLaunchSpecFor('opencode2')!
  const resumed = () => {
    const record = host?.collaboratorsForTests().deps.store.getRecord(HOST_TEST_SESSION)
    const handle = record?.providerHandleChain.at(-1)?.handle
    return handle
      ? {
          sessionId: handle.nativeId,
          key: agentSessionProviderHandleKey(handle),
          mayBeUnsaved: async () => false,
          lossKeys: []
        }
      : null
  }
  const launch = async () => ({
    spec,
    command: program,
    prefixArgs: [],
    args: [script, 'acp'],
    cwd,
    envToDelete: [],
    fullAccess: true,
    resume: resumed(),
    ...(await withOpenCodeDoor(
      HOST_TEST_SESSION,
      await withKeyOf('opencode2', HOST_TEST_SESSION, { env: {}, release: async () => {} }),
      []
    ))
  })
  const log = (message: string, details?: unknown): void => void logged.push([message, details])
  let host: StructuredAgentSessionHost | undefined
  const adapter = new AcpStructuredSessionAdapter({
    spec,
    resolveLaunch: launch as never,
    readLaunch: launch as never,
    dataDirectory: join(home, 'app'),
    readProcessStartTime: async () => 1,
    stopGraceMs: 1,
    logger: { warn: log, error: log },
    connect: createOpenCodeAcpConnection,
    onDispatchSettledLate: (settlement) => host?.settleLateDispatch(settlement),
    onEvent: (event) => host?.handleAdapterEvent(event)
  })
  const agents = new StructuredAgentRegistry([
    { definition: acpStructuredAgentDefinition(spec), adapter }
  ])
  const router = new StructuredAgentSessionAdapterRouter(agents, () => adapter.closeAll())
  const rig = await createQueuedMessageTestRig({
    attach: {
      provider: 'opencode2',
      agent: 'opencode2',
      providerHandle: undefined,
      accountHome: { kind: 'opencode', locator: { kind: 'unmanaged' } }
    },
    hostDeps: { agents, adapter: router }
  })
  host = rig.host
  const outcomes: string[] = []
  const unsubscribe = host.subscribeTurnCompletions({
    id: 'test',
    emit: (event) => event.type === 'completion' && outcomes.push(event.completion.outcome)
  })
  close = async () => {
    unsubscribe()
    await router.closeAll()
    await rig.dispose()
  }
  expect(await rig.send('Oi').result).toMatchObject({ ok: true })
  const answered = (many: number) =>
    vi.waitFor(() => expect(outcomes).toHaveLength(many), { timeout: 15_000, interval: 30 })
  await answered(1)
  const page = await host.history({ sessionId: HOST_TEST_SESSION, direction: 'tail' })
  const seen = readFileSync(join(bin, 'seen.jsonl'), 'utf8').trim().split('\n')
  return {
    outcome: outcomes[0],
    rows: JSON.stringify(page),
    opened: JSON.parse(seen.at(-1)!) as { argv: string[]; env: Record<string, string> },
    /** Another question, after the person picked this other model. */
    askOn: async (model: string, answer: Reply) => {
      replies = [answer]
      setChatsOfAccess(() => keyChat(model, 'full-access'))
      const fence = rig.host.collaboratorsForTests().sessions.get(HOST_TEST_SESSION)?.child?.fence
      const sent = rig.send('E agora?', undefined, { carried: { model }, fence })
      expect(await sent.result).toMatchObject({ ok: true })
      await answered(2)
    }
  }
}

/** Every file the app left in its folder, with what is in it. */
const kept = (folder: string): string =>
  readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => readFileSync(join(entry.parentPath, entry.name), 'latin1'))
    .join('\n')

it('answers, sends only the key in use, and leaves it in no file, argument, row or log', async () => {
  const { outcome, rows, opened } = await ask(says('Oi, exilado.'))
  expect(outcome).toBe('success')
  expect(rows).toContain('Oi, exilado.')
  expect(received.map(({ key }) => key)).toEqual([`Bearer ${PRETEND_KEYS.deepseek}`])
  expect(opened.env.DEEPSEEK_API_KEY).toBe(PRETEND_KEYS.deepseek)
  expect(opened.env.OPENCODE_CONFIG_CONTENT).toContain('{env:DEEPSEEK_API_KEY}')
  expect(JSON.stringify({ ...opened.env, DEEPSEEK_API_KEY: '' })).not.toContain('inventada')
  expect(JSON.stringify(opened.argv)).not.toContain('inventada')
  expect(rows + JSON.stringify(logged) + kept(join(home, 'app'))).not.toContain('inventada')
  expect(spendOf(HOST_TEST_SESSION)).toEqual({ tokens: 321, dollars: 0.0021 })
})

it('uses the tools of the app, and a command that lists the environment shows no key', async () => {
  const uses = (command: string): Reply => ({
    status: 200,
    body: {
      choices: [
        {
          message: {
            role: 'assistant',
            tool_calls: [
              {
                id: 'call_1',
                type: 'function',
                function: { name: 'pc_run', arguments: JSON.stringify({ command }) }
              }
            ]
          }
        }
      ]
    }
  })
  const { outcome, rows } = await ask(uses(LIST), says('Pronto.'))
  expect(outcome).toBe('success')
  const { content } = JSON.parse(received[1]!.body).messages.at(-1)
  expect(content).toMatch(/^Exit code 0[^]*PATH/i)
  expect(content).not.toMatch(/API_KEY|inventada|\[key\]/i)
  expect(rows).not.toContain('inventada')
})

it.each([
  [
    'a refused key',
    refuses(401, 'Authentication Fails, Your api key is invalid'),
    /api key is invalid/
  ],
  ['no balance', refuses(402, 'Insufficient Balance'), /Insufficient Balance/],
  ['a limit', refuses(429, 'Too many requests'), /usageLimitReached|Too many requests/]
])('says %s and asks only once', async (_name, reply, words) => {
  const { outcome, rows } = await ask(reply)
  expect(outcome).toBe('failure')
  expect(rows).toMatch(words)
  expect(received).toHaveLength(1)
})

it('hides a key the company repeats in its refusal', async () => {
  const { rows } = await ask(refuses(401, `Your api key ${PRETEND_KEYS.deepseek} is invalid`))
  expect(rows).toContain('Your api key [key] is invalid')
  expect(rows + JSON.stringify(logged)).not.toContain('inventada')
})

const states = (): string[] => {
  try {
    return readdirSync(join(home, 'app', KEY_STATE_FOLDER))
  } catch {
    return []
  }
}
const isRunning = (pid: number): boolean => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}
const servicePid = (folder: string): number =>
  JSON.parse(
    readFileSync(join(home, 'app', KEY_STATE_FOLDER, folder, 'opencode', 'service.json'), 'utf8')
  ).pid

it('opens another program for another model, and nothing of the one before goes on', async () => {
  const { askOn } = await ask(says('Oi.'))
  const [first] = states()
  const before = servicePid(first!)
  await askOn('openrouter/deepseek/other', says('Sigo aqui.'))
  expect(received.map(({ key }) => key)).toEqual([
    `Bearer ${PRETEND_KEYS.deepseek}`,
    `Bearer ${PRETEND_KEYS.openrouter}`
  ])
  expect(JSON.parse(received[1]!.body).model).toBe('deepseek/other')
  await vi.waitFor(() => expect(isRunning(before)).toBe(false))
  await vi.waitFor(() => expect(states()).not.toContain(first), { timeout: 5_000 })
  const after = servicePid(states()[0]!)
  await close()
  close = async () => {}
  await vi.waitFor(() => expect(states()).toEqual([]), { timeout: 5_000 })
  expect(isRunning(after)).toBe(false)
})

it('ends what runs with a key that was erased, and only with that one', async () => {
  await ask(says('Oi.'))
  const pid = servicePid(states()[0]!)
  await closeKeyStatesOf('google')
  expect(isRunning(pid)).toBe(true)
  await closeKeyStatesOf('deepseek')
  expect(isRunning(pid)).toBe(false)
  expect(states()).toEqual([])
})

it.runIf(process.platform === 'linux')(
  'shows no key to a command that reads the environment of every program',
  async () => {
    // Said openly the shield refuses it, so here it hides in a script.
    const script = join(tmpdir(), `poe2-lista-${process.pid}.sh`)
    writeFileSync(script, 'ps axeww | grep -o "[A-Z_]*_KEY=[^ ]*inventada[^ ]*"')
    const command = `sh ${script}`
    const call = { name: 'pc_run', arguments: JSON.stringify({ command }) }
    const { rows } = await ask(
      {
        status: 200,
        body: {
          choices: [
            {
              message: {
                role: 'assistant',
                tool_calls: [{ id: 'call_1', type: 'function', function: call }]
              }
            }
          ]
        }
      },
      says('Pronto.')
    ).finally(() => rmSync(script))
    const { content } = JSON.parse(received[1]!.body).messages.at(-1)
    expect(content).toContain('DEEPSEEK_API_KEY=[key]')
    expect(rows + content).not.toMatch(/sk-inventada|sk-or-v1/)
  }
)

it('waits for a slow answer', async () => {
  const { outcome, rows } = await ask({ ...says('Demorei.'), afterMs: 3_000 })
  expect(outcome).toBe('success')
  expect(rows).toContain('Demorei.')
})
