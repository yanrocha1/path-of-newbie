// @vitest-environment happy-dom
// From the window to the record of the conversation, with the real filter of the app in the middle.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { AgentModelCatalogService } from '../../native-chat/agent-model-catalog/agent-model-catalog-service-contract'
import type { AgentSessionWriteFailure } from '../../../shared/agent-session/failures/agent-session-write-failure'
import type { SelectionOutcome } from '../../../shared/agent-session/options/selection/structured-agent-session-selection-operations'
import type { AgentSessionModelCatalogResult } from '../../../shared/agent-session/agent-session-wire'
import { AiAccess, setAiAccess, setChatsOfAccess, type ChatOfAccess } from './ai-access'
import { guardAllowedIpcArgs, installPoe2IpcGuard } from '../ipc-guard'
import {
  HOST_TEST_NOW,
  hostTestCatalogReadOperation
} from '../../native-chat/agent-session-wire/host/testing/structured-agent-session-host-test-data.test-fixture'
import {
  createQueuedMessageTestRig,
  type QueuedMessageTestRig
} from '../../native-chat/agent-session-wire/host/testing/structured-agent-session-queued-message-rig.test-fixture'
import { setStructuredAgentSessionHost } from '../../native-chat/agent-session-wire/host/structured-agent-session-registry'
import { request } from '../../runtime/rpc/methods/structured-sessions/protocol/structured-agent-session-rpc-client.test-fixture'
import { dispatcher } from '../../runtime/rpc/methods/structured-sessions/protocol/structured-agent-session-rpc.test-fixture'

// The window's own code, which the types of this side do not reach.
const { agentSessionWriteFailureText } = await vi.importActual<{
  agentSessionWriteFailureText: (failure: AgentSessionWriteFailure, write: 'option') => string
}>('@/components/native-chat/messages/notices/agent-session-write-notice-text')
const { setStructuredSessionSelectionOption } = await vi.importActual<{
  setStructuredSessionSelectionOption: (
    target: { kind: 'local' },
    sessionId: string,
    fence: number,
    key: string,
    value: string
  ) => Promise<SelectionOutcome>
}>('@/lib/agent-session/launch/structured-agent-session-launch-options')
const { callStructuredAgentSession } = await vi.importActual<{
  callStructuredAgentSession: (
    target: { kind: 'local' },
    method: string,
    params: unknown
  ) => Promise<unknown>
}>('@/runtime/native-chat/requests/structured-agent-session-call')
const { updatePreferences } = await vi.importActual<{
  updatePreferences: (change: { language: 'pt' }) => void
}>('@/poe2/preferences/preferences-store')

const EFFORTS = ['low', 'high'].map((value) => ({ value, label: value }))
const list = (...ids: string[]): AgentSessionModelCatalogResult => ({
  origin: 'probe',
  fetchedAt: 1,
  models: ids.map((id) => ({ id, label: id, isDefault: id === ids[0], efforts: EFFORTS }))
})

let folder = ''
let rig: QueuedMessageTestRig
let catalog = list('opus', 'sonnet')
/** The same record as another AI's, to see what each may be given. */
let seenAs: Partial<NonNullable<ChatOfAccess>> = {}
const SESSION = () => rig.store.listRecords()[0]!.sessionId
const saved = () => rig.store.getRecord(SESSION())?.options

// oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: a chat reads only these.
const modelCatalog = {
  captureRead: hostTestCatalogReadOperation,
  read: async () => catalog,
  providerStarted: () => {}
} as Partial<AgentModelCatalogService> as AgentModelCatalogService

async function open(agent: 'claude' | 'codex' = 'claude'): Promise<void> {
  rig = await createQueuedMessageTestRig({
    ...(agent === 'claude' ? { agent } : {}),
    readOptions: async () => ({ models: [], current: { model: 'opus' } }),
    hostDeps: {
      modelCatalog
    }
  })
  setStructuredAgentSessionHost(rig.host)
  setChatsOfAccess((id) => {
    const record = rig.store.getRecord(id)
    return record && { ...record, ...seenAs }
  })
}

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'poe2-options-'))
  vi.spyOn(Date, 'now').mockReturnValue(HOST_TEST_NOW)
  updatePreferences({ language: 'pt' })
  setAiAccess(
    new AiAccess({
      userDataDir: folder,
      places: { homes: [folder], appData: folder, env: {} },
      cwd: () => folder
    })
  )
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  let answer: (event: unknown, args: unknown) => unknown = () => undefined
  const ipc = {
    handle: (_channel: string, listener: typeof answer) => void (answer = listener),
    on: () => undefined
  }
  installPoe2IpcGuard(ipc, () => folder)
  const rpc = dispatcher()
  ipc.handle('runtime:call', (_event, asked) => {
    const { method, params }: { method: string; params: unknown } = Object(asked)
    return rpc.dispatch(request(method, params))
  })
  vi.stubGlobal('api', {
    app: {},
    // What Electron does with an error: only its words get to the window.
    runtime: {
      call: async (asked: unknown) => {
        try {
          return structuredClone(await answer({}, structuredClone(asked)))
        } catch (error) {
          throw new Error(`Error invoking remote method 'runtime:call': ${String(error)}`)
        }
      }
    }
  })
})
afterEach(async () => {
  catalog = list('opus', 'sonnet')
  seenAs = {}
  setStructuredAgentSessionHost(null)
  setAiAccess(null)
  setChatsOfAccess(() => null)
  await rig.dispose()
  rmSync(folder, { recursive: true, force: true })
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const wasNotChanged = "The setting wasn't changed."

const pick = (key: string, value: string) =>
  setStructuredSessionSelectionOption({ kind: 'local' }, SESSION(), 1, key, value)

/** What the person reads when it did not change. */
async function refusal(key: string, value: string): Promise<string> {
  const before = saved()
  const outcome = await pick(key, value)
  expect(outcome.kind).toBe('refused')
  expect(saved()).toEqual(before)
  return outcome.kind === 'refused' && outcome.failure
    ? agentSessionWriteFailureText(outcome.failure, 'option')
    : ''
}

const MOMENTS = ['new', 'idle', 'answering']
async function reach(moment: string): Promise<void> {
  if (moment !== 'new') {
    const message = await rig.workingSend()
    if (moment === 'idle') {
      await rig.settleAccepted(message, 'first')
    }
  }
}

it.each(MOMENTS)(
  'changes model, effort and fast mode in a conversation that is %s',
  async (moment) => {
    await open()
    await reach(moment)
    // Sent together, as the window does.
    const outcomes = await Promise.all([
      pick('model', 'sonnet'),
      pick('effort', 'high'),
      pick('fastMode', 'true')
    ])
    expect(outcomes.map(({ kind }) => kind)).toEqual(['accepted', 'accepted', 'accepted'])
    expect(saved()).toMatchObject({ model: 'sonnet', effort: 'high', fastMode: 'true' })
    await pick('fastMode', 'false')
    expect(saved()).toMatchObject({ fastMode: 'false' })
  }
)

it.each([
  ['model', 'haiku', 'Este modelo não está na lista desta conversa.'],
  ['model', '--dangerously-skip-permissions', 'Este modelo não está na lista desta conversa.'],
  ['model', 'opus and more', 'Este modelo não está na lista desta conversa.'],
  ['effort', 'everything', 'O app não muda esta opção com a conversa já aberta.'],
  ['fastMode', 'yes', 'O app não muda esta opção com a conversa já aberta.'],
  ['personality', 'friendly', 'O app não muda esta opção com a conversa já aberta.'],
  ['permissionMode', 'full-access', 'Leia antes o aviso do acesso total.']
])('says that %s did not change to %s, and why', async (key, value, why) => {
  await open()
  expect(await refusal(key, value)).toBe(`${why} ${wasNotChanged}`)
})

/** ChatGPT's list: one model has a faster speed, the other says it has none. */
const speeds: AgentSessionModelCatalogResult = {
  origin: 'probe',
  fetchedAt: 1,
  models: [
    { id: 'gpt-a', tiers: [{ value: 'priority', label: 'Fast' }] },
    { id: 'gpt-b', tiers: [] }
  ].map(({ id, tiers }) => ({
    id,
    label: id,
    isDefault: id === 'gpt-a',
    efforts: EFFORTS,
    serviceTiers: tiers
  }))
}

it.each(MOMENTS)('changes the speed of ChatGPT in a conversation that is %s', async (moment) => {
  catalog = speeds
  await open('codex')
  await reach(moment)
  const outcomes = await Promise.all([pick('model', 'gpt-a'), pick('serviceTier', 'priority')])
  expect(outcomes.map(({ kind }) => kind)).toEqual(['accepted', 'accepted'])
  expect(saved()).toMatchObject({ model: 'gpt-a', serviceTier: 'priority' })
  for (const other of ['flex', '--fast', 'fast please']) {
    expect(await refusal('serviceTier', other)).toBe(
      `Esta velocidade não está na lista desta conversa. ${wasNotChanged}`
    )
  }
  expect((await pick('serviceTier', 'default')).kind).toBe('accepted')
  expect(saved()).toMatchObject({ serviceTier: 'default' })
})

it('gives the speed of ChatGPT to no other AI', async () => {
  catalog = speeds
  await open()
  expect(await refusal('serviceTier', 'priority')).toContain('Esta velocidade não está')
})

it('sends no message before the model picked for it', async () => {
  await open()
  const order: string[] = []
  const { setOption, send } = rig.host
  rig.host.setOption = (...asked) => (order.push('model'), setOption(...asked))
  rig.host.send = (...asked) => (order.push('message'), send(...asked))
  const body = { kind: 'message', role: 'user', blocks: [{ type: 'text', text: 'go' }] }
  const envelope = rig.envelope({ body }, 'agentSession.send', `1800000000000-${'1'.repeat(32)}`)
  await Promise.all([
    pick('model', 'sonnet'),
    callStructuredAgentSession({ kind: 'local' }, 'agentSession.send', { envelope, body }).catch(
      () => {}
    )
  ])
  expect(order).toEqual(['model', 'message'])
})

it('never takes the free AI to a paid model, even one its list has', async () => {
  catalog = list('opencode/big-pickle', 'opencode/claude-opus-5-6', 'openrouter/some-free')
  seenAs = { provider: 'opencode' }
  await open()
  expect((await pick('model', 'opencode/big-pickle')).kind).toBe('accepted')
  for (const paid of ['opencode/claude-opus-5-6', 'openrouter/some-free']) {
    expect(await refusal('model', paid)).toContain('não está na lista')
  }
})

it('leaves no other way to set an option, where the list would not be read', async () => {
  await open()
  const asked = [{ method: 'agentSession.setOption', params: { key: 'model', value: 'haiku' } }]
  expect(() => guardAllowedIpcArgs('runtime:subscribe', asked, () => folder)).toThrow(/by a call/)
})

it('never takes a key to the models of another company', async () => {
  catalog = list('deepseek/one', 'deepseek/two', 'openrouter/one')
  seenAs = { provider: 'opencode2', options: { model: 'deepseek/one' } }
  await open()
  expect((await pick('model', 'deepseek/two')).kind).toBe('accepted')
  expect(await refusal('model', 'openrouter/one')).toContain('não está na lista')
})

it('says so when the list of models cannot be read', async () => {
  await open()
  setStructuredAgentSessionHost(null)
  expect(await refusal('model', 'sonnet')).toContain('não conseguiu ler a lista de modelos')
})
