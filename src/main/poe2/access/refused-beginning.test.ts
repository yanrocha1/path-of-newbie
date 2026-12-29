// @vitest-environment happy-dom
// The first message of a new conversation, by the window's own launch, with the real filter in the middle.
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { closeWindow, openWindow, SENTENCES } from './filtered-window.test-fixture'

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
let opened: ReturnType<typeof openWindow>
beforeEach(() => {
  opened = openWindow()
})
afterEach(closeWindow)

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
it.each(
  (['pt', 'en'] as const).flatMap((language) =>
    CAUSES.map(([agent, options, why]) => ({ language, agent, options, why }))
  )
)('gives the first message back in $language: $why', async ({ language, agent, options, why }) => {
  updatePreferences({ language })
  const { sessionId, settlement, promptDeliveryResult } = begin(agent, options)
  expect((await settlement).kind).toBe('failed')
  expect(await promptDeliveryResult).toMatchObject({ delivered: false, inComposer: true })
  expect(opened.begun).toEqual([])
  expect(getStructuredAgentSessionPendingSends(sessionId)).toEqual([])
  expect(inField(sessionId)).toBe(WORDS)
  expect(getStructuredAgentSessionSendNotice(sessionId)).toContain(SENTENCES[language][why])
})

it('keeps a real failure of the beginning as one that maybe began', async () => {
  const { sessionId, settlement } = begin('claude', { effort: 'high' })
  expect((await settlement).kind).toBe('visibility-unknown')
  expect(opened.begun.length).toBeGreaterThan(0)
  expect(inField(sessionId)).toBe('')
  expect(getStructuredAgentSessionPendingSends(sessionId)).toMatchObject([{ phase: 'unconfirmed' }])
})

it('leaves a refusal of Orca without a reason in its general words', async () => {
  opened.refusal = { code: 'structured_agent_session_unsupported', message: 'no' }
  const { sessionId, settlement } = begin('claude', { effort: 'high' })
  expect((await settlement).kind).toBe('failed')
  expect(getStructuredAgentSessionSendNotice(sessionId)).toBe(
    "Orca couldn't confirm what happened. Check the chat."
  )
})
