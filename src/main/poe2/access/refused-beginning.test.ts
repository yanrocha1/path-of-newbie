// @vitest-environment happy-dom
// The first message of a new conversation, by the window's own launch, with the real filter in the middle.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { RUNTIME_CAPABILITIES } from '../../../shared/remote-runtime/protocol/protocol-version'
import { AiAccess, setAiAccess } from './ai-access'
import { installPoe2IpcGuard } from '../ipc-guard'

// The window's own code, which the types of this side do not reach.
const { beginStructuredAgentLaunchSettlement } = await vi.importActual<{
  beginStructuredAgentLaunchSettlement: (
    workspace: string,
    agent: string,
    options: object,
    hooks: object
  ) => {
    sessionId: string
    settlement: Promise<{ kind: string }>
    promptDeliveryResult?: Promise<{ delivered: boolean; inComposer?: boolean }>
  }
}>('@/lib/agent-session/launch/continuation/structured-agent-launch-settlement')
const { COMPANION_WORKSPACE_ID } = await vi.importActual<{ COMPANION_WORKSPACE_ID: string }>(
  '@/poe2/chat/companion-workspace'
)
const { getStructuredAgentSessionSendNotice, getStructuredAgentSessionPendingSends } =
  await vi.importActual<{
    getStructuredAgentSessionSendNotice: (sessionId: string) => string | null
    getStructuredAgentSessionPendingSends: (sessionId: string) => readonly { phase: string }[]
  }>('@/components/native-chat/session/structured/delivery/structured-agent-session-pending-sends')
const { readNativeChatComposerDraft } = await vi.importActual<{
  readNativeChatComposerDraft: (scope: string) => { text: string }
}>('@/components/native-chat/drafts/native-chat-composer-draft-store')
const { updatePreferences } = await vi.importActual<{
  updatePreferences: (change: { language: 'pt' | 'en' }) => void
}>('@/poe2/preferences/preferences-store')

const WORDS = 'important words'
let folder = ''
/** What got past the filter to begin a conversation. */
let begun: unknown[] = []

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'poe2-beginning-'))
  begun = []
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  setAiAccess(
    new AiAccess({
      userDataDir: folder,
      places: { homes: [folder], appData: folder, env: {} },
      cwd: () => folder
    })
  )
  let answer: (event: unknown, args: unknown) => unknown = () => undefined
  const ipc = {
    handle: (_channel: string, listener: typeof answer) => void (answer = listener),
    on: () => undefined
  }
  installPoe2IpcGuard(ipc, () => folder)
  ipc.handle('runtime:call', (_event, asked) => {
    const { method, params }: { method: string; params: unknown } = Object(asked)
    const reply = { id: 'test', _meta: { runtimeId: 'test' } }
    if (method === 'agentSession.createSupport') {
      return { ...reply, ok: true, result: { supported: true } }
    }
    if (method === 'agentSession.create') {
      begun.push(params)
    }
    return { ...reply, ok: false, error: { code: 'runtime_error', message: 'it broke' } }
  })
  vi.stubGlobal('api', {
    app: {},
    runtime: {
      getStatus: async () => ({ capabilities: [...RUNTIME_CAPABILITIES] }),
      call: async (asked: unknown) => structuredClone(await answer({}, structuredClone(asked)))
    }
  })
})
afterEach(() => {
  setAiAccess(null)
  rmSync(folder, { recursive: true, force: true })
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

let launches = 0
const begin = (agent: string, launchOptions: Record<string, string>) =>
  beginStructuredAgentLaunchSettlement(
    COMPANION_WORKSPACE_ID,
    agent,
    {
      requestId: `beginning-${++launches}`,
      prompt: WORDS,
      launchOptions,
      executionHostId: 'local'
    },
    {}
  )
const inField = (sessionId: string) =>
  readNativeChatComposerDraft(`agent-session:${sessionId}`).text

const CAUSES = [
  ['claude', { effort: 'everything' }, 'value'],
  ['claude', { permissionMode: 'full-access' }, 'untold'],
  ['opencode', { model: 'opencode/paid' }, 'free'],
  ['opencode2', { model: 'other/one' }, 'key'],
  ['claude', { serviceTier: 'priority' }, 'speed']
] as const
const SENTENCES = {
  pt: {
    value: 'O app não conhece este valor para esta opção.',
    untold: 'Leia antes o aviso do acesso total.',
    free: 'A IA grátis só usa modelos grátis.',
    key: 'A chave desta conversa não paga este modelo.',
    speed: 'Esta IA não oferece esta velocidade.'
  },
  en: {
    value: "The app doesn't know this value for this option.",
    untold: 'Read the full access warning first.',
    free: 'The free AI only uses free models.',
    key: "This conversation's key doesn't pay for this model.",
    speed: 'This AI does not offer this speed.'
  }
}

it.each(
  (['pt', 'en'] as const).flatMap((language) =>
    CAUSES.map(([agent, options, why]) => ({ language, agent, options, why }))
  )
)('gives the first message back in $language: $why', async ({ language, agent, options, why }) => {
  updatePreferences({ language })
  const { sessionId, settlement, promptDeliveryResult } = begin(agent, options)
  expect((await settlement).kind).toBe('failed')
  expect(await promptDeliveryResult).toMatchObject({ delivered: false, inComposer: true })
  expect(begun).toEqual([])
  expect(getStructuredAgentSessionPendingSends(sessionId)).toEqual([])
  expect(inField(sessionId)).toBe(WORDS)
  expect(getStructuredAgentSessionSendNotice(sessionId)).toContain(SENTENCES[language][why])
})

it('keeps a real failure of the beginning as one that maybe began', async () => {
  const { sessionId, settlement } = begin('claude', { effort: 'high' })
  expect((await settlement).kind).toBe('visibility-unknown')
  expect(begun.length).toBeGreaterThan(0)
  expect(inField(sessionId)).toBe('')
  expect(getStructuredAgentSessionPendingSends(sessionId)).toMatchObject([{ phase: 'unconfirmed' }])
})
