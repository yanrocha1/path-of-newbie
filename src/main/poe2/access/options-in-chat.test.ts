// @vitest-environment happy-dom
// From the window to the record of the conversation, with the real filter of the app in the middle.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { agentSessionThrownFailure } from '../../../shared/agent-session/failures/agent-session-write-failure'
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
  agentSessionWriteFailureText: (
    failure: AgentSessionWriteFailure,
    write: 'option' | 'send'
  ) => string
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
const { sendStructuredAgentSessionMessage, resetStructuredAgentSessionSendsForTests } =
  await vi.importActual<{
    sendStructuredAgentSessionMessage: (input: {
      sessionId: string
      target: { kind: 'local' }
      text: string
      options?: Record<string, string>
      selection?: Record<string, string>
      targetSelection?: object
    }) => { outcome: Promise<string> } | null
    resetStructuredAgentSessionSendsForTests: () => void
  }>('@/components/native-chat/session/structured/delivery/structured-agent-session-message-sender')
const { getStructuredAgentSessionSendNotice } = await vi.importActual<{
  getStructuredAgentSessionSendNotice: (sessionId: string) => string | null
}>('@/components/native-chat/session/structured/delivery/structured-agent-session-pending-sends')
const { readNativeChatComposerDraft, updateNativeChatComposerDraft } = await vi.importActual<{
  readNativeChatComposerDraft: (scope: string) => { text: string } | null | undefined
  updateNativeChatComposerDraft: (scope: string, to: { text: string }, how: 'immediate') => void
}>('@/components/native-chat/drafts/native-chat-composer-draft-store')
const { updatePreferences } = await vi.importActual<{
  updatePreferences: (change: { language: 'pt' | 'en' }) => void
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
let isListStuck = false
/** The same record as another AI's, to see what each may be given. */
let seenAs: Partial<NonNullable<ChatOfAccess>> = {}
const SESSION = () => rig.store.listRecords()[0]!.sessionId
const saved = () => rig.store.getRecord(SESSION())?.options

// oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: a chat reads only these.
const modelCatalog = {
  captureRead: hostTestCatalogReadOperation,
  read: async () => (isListStuck ? new Promise<never>(() => {}) : catalog),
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
  resetStructuredAgentSessionSendsForTests()
  vi.useRealTimers()
  isListStuck = false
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

const UNKNOWN = 'O app não conhece este valor para esta opção.'
it.each([
  ['model', 'haiku', 'Este modelo não está na lista desta conversa.'],
  ['model', '--dangerously-skip-permissions', UNKNOWN],
  ['model', 'opus and more', UNKNOWN],
  ['effort', 'everything', UNKNOWN],
  ['fastMode', 'yes', UNKNOWN],
  ['permissionMode', 'own', UNKNOWN],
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
      `Esta IA não oferece esta velocidade. ${wasNotChanged}`
    )
  }
  expect((await pick('serviceTier', 'default')).kind).toBe('accepted')
  expect(saved()).toMatchObject({ serviceTier: 'default' })
})

it('gives the speed of ChatGPT to no other AI', async () => {
  catalog = speeds
  await open()
  expect(await refusal('serviceTier', 'priority')).toContain('Esta IA não oferece esta velocidade.')
})

const ask = (method: string, fields: object, id: string): Promise<unknown> =>
  callStructuredAgentSession({ kind: 'local' }, method, {
    envelope: rig.envelope({ ...fields }, method, `1800000000000-${id.repeat(32)}`),
    ...fields
  })
const body = { kind: 'message', role: 'user', blocks: [{ type: 'text', text: 'go' }] }
/** What reaches the conversation, in order. */
function reached(): string[] {
  const order: string[] = []
  const { setOption, send, cancel } = rig.host
  rig.host.setOption = (...asked) => (order.push(asked[1].key), setOption(...asked))
  rig.host.send = (...asked) => (order.push('message'), send(...asked))
  rig.host.cancel = (...asked) => (order.push('stop'), cancel(...asked))
  return order
}
/** Why it was refused, as the window reads it. */
async function whyNot(asked: Promise<unknown>): Promise<string> {
  const error = await asked.then(
    () => null,
    (thrown: unknown) => thrown
  )
  return agentSessionWriteFailureText(agentSessionThrownFailure(error, 'invalid_argument'), 'send')
}

it('sends no message before the model picked for it', async () => {
  await open()
  const order = reached()
  await Promise.all([
    pick('model', 'sonnet'),
    ask('agentSession.send', { body }, '1').catch(() => {})
  ])
  expect(order).toEqual(['model', 'message'])
})

it('holds a message for one wait, however many models were picked before it', async () => {
  await open()
  const order = reached()
  isListStuck = true
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  const picks = [pick('model', 'sonnet'), pick('model', 'opus')]
  void ask('agentSession.send', { body }, '1').catch(() => {})
  await vi.advanceTimersByTimeAsync(7_900)
  expect(order).toEqual([])
  await vi.advanceTimersByTimeAsync(200)
  expect(order).toEqual(['message'])
  expect((await Promise.all(picks)).map(({ kind }) => kind)).toEqual(['refused', 'refused'])
})

it('drops by Stop the message that still waits, and no message after it', async () => {
  await open()
  const order = reached()
  isListStuck = true
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  void pick('model', 'sonnet')
  const dropped = ask('agentSession.send', { body }, '1')
  await vi.advanceTimersByTimeAsync(100)
  // What stops only the background work leaves the message where it is.
  const background = { turnId: 'background-tasks', scope: 'background-tasks' }
  void ask('agentSession.cancel', background, '2').catch(() => {})
  await vi.advanceTimersByTimeAsync(100)
  void ask('agentSession.cancel', {}, '3').catch(() => {})
  expect(await dropped).toMatchObject({
    ok: false,
    refusal: { details: { reason: 'appStoppedFirst' } }
  })
  void ask('agentSession.send', { body }, '4').catch(() => {})
  await vi.advanceTimersByTimeAsync(8_000)
  expect(order).toEqual(['stop', 'stop', 'message'])
})

it('says the exact reason when a conversation is refused at its beginning', async () => {
  await open()
  const create = (agent: string, options: object) =>
    whyNot(ask('agentSession.create', { agent, options }, '5'))
  expect(await create('claude', { effort: 'everything' })).toContain(UNKNOWN)
  expect(await create('opencode', { model: 'opencode/paid' })).toContain('só usa modelos grátis')
  expect(await create('opencode2', { model: 'other/one' })).toContain('não paga este modelo')
  expect(await create('claude', { serviceTier: 'priority' })).toContain(
    'não oferece esta velocidade'
  )
})

it('never takes the free AI to a paid model, even one its list has', async () => {
  catalog = list('opencode/big-pickle', 'opencode/claude-opus-5-6', 'openrouter/some-free')
  seenAs = { provider: 'opencode' }
  await open()
  expect((await pick('model', 'opencode/big-pickle')).kind).toBe('accepted')
  for (const paid of ['opencode/claude-opus-5-6', 'openrouter/some-free']) {
    expect(await refusal('model', paid)).toContain('A IA grátis só usa modelos grátis.')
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
  expect(await refusal('model', 'openrouter/one')).toContain('não paga este modelo')
})

it('says so when the list of models cannot be read', async () => {
  await open()
  setStructuredAgentSessionHost(null)
  expect(await refusal('model', 'sonnet')).toContain('não conseguiu ler a lista de modelos')
})

const WORDS = 'important words'
const draftScope = () => `agent-session:${SESSION()}`
/** The window's own send, with what the message brings beside its words. */
const write = (beside: object = {}) =>
  sendStructuredAgentSessionMessage({
    sessionId: SESSION(),
    target: { kind: 'local' },
    text: WORDS,
    ...beside
  })!.outcome
/** The words are back in the field, and this is what the person reads. */
async function givenBack(outcome: Promise<string>): Promise<string> {
  expect(await outcome).toBe('returned')
  expect(readNativeChatComposerDraft(draftScope())?.text).toBe(WORDS)
  updateNativeChatComposerDraft(draftScope(), { text: '' }, 'immediate')
  return getStructuredAgentSessionSendNotice(SESSION()) ?? ''
}

const SENTENCES = {
  pt: {
    stopped: 'Você parou antes de a mensagem sair.',
    ai: 'Uma conversa não troca de IA.',
    value: 'O app não conhece este valor para esta opção.',
    speed: 'Esta IA não oferece esta velocidade.',
    unread: 'O app não conseguiu ler a lista de modelos desta conversa.'
  },
  en: {
    stopped: 'You stopped before the message went out.',
    ai: "A conversation doesn't change to another AI.",
    value: "The app doesn't know this value for this option.",
    speed: 'This AI does not offer this speed.',
    unread: 'The app could not read the list of models of this conversation.'
  }
}

it.each(['pt', 'en'] as const)('gives a refused message back and says why, in %s', async (own) => {
  updatePreferences({ language: own })
  const say = SENTENCES[own]
  catalog = speeds
  await open('codex')
  const order = reached()
  expect(await givenBack(write({ targetSelection: { agent: 'claude' } }))).toContain(say.ai)
  expect(await givenBack(write({ options: { effort: 'everything' } }))).toContain(say.value)
  expect(await givenBack(write({ options: { serviceTier: 'flex' } }))).toContain(say.speed)
  expect(await givenBack(write({ selection: { serviceTier: 'flex' } }))).toContain(say.speed)
  catalog = { origin: 'unknown' }
  expect(await givenBack(write({ options: { serviceTier: 'flex' } }))).toContain(say.unread)

  isListStuck = true
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  void pick('model', 'gpt-b')
  const stopped = write()
  await vi.advanceTimersByTimeAsync(100)
  void ask('agentSession.cancel', {}, '7').catch(() => {})
  expect(await givenBack(stopped)).toContain(say.stopped)
  await vi.advanceTimersByTimeAsync(8_000)
  expect(order).toEqual(['stop'])
})

it('sends a message with a speed of the list, or the one its conversation already has', async () => {
  catalog = speeds
  await open('codex')
  expect(await write({ options: { serviceTier: 'priority' } })).toBe('recorded')
  await pick('serviceTier', 'priority')
  catalog = { origin: 'unknown' }
  expect(await write({ options: { serviceTier: 'priority' } })).toBe('recorded')
})

it('says the list did not come when it tells no speeds', async () => {
  catalog = list('gpt-a')
  await open('codex')
  expect(await refusal('serviceTier', 'priority')).toContain(SENTENCES.pt.unread)
})
