import { beforeEach, expect, it, vi } from 'vitest'
import {
  readNativeChatComposerDraft,
  updateNativeChatComposerDraft
} from '@/components/native-chat/drafts/native-chat-composer-draft-store'

const mocks = vi.hoisted(() => ({ call: vi.fn(), close: vi.fn() }))
vi.mock('@/runtime/native-chat/requests/structured-agent-session-call', () => ({
  callStructuredAgentSession: mocks.call
}))
vi.mock('@/store', () => ({
  useAppStore: { getState: () => ({ closeUnifiedTab: mocks.close }) }
}))
const { deleteChat } = await import('./delete-chat')

const chat = { tab: { id: 'tab', entityId: 'one' } } as Parameters<typeof deleteChat>[0]
const written = (): string => readNativeChatComposerDraft('agent-session:one').text

beforeEach(() => {
  updateNativeChatComposerDraft('agent-session:one', { text: 'não enviei' }, 'immediate')
  updateNativeChatComposerDraft('agent-session:two', { text: 'outra' }, 'immediate')
})

it('takes what was being written in it, and only that', async () => {
  mocks.call.mockResolvedValue({ outcome: 'deleted' })
  expect(await deleteChat(chat)).toBe(true)
  expect(written()).toBe('')
  expect(readNativeChatComposerDraft('agent-session:two').text).toBe('outra')
})

it('keeps it when the conversation did not go', async () => {
  mocks.call.mockResolvedValue({ outcome: 'refused', reason: 'busy' })
  expect(await deleteChat(chat)).toBe(false)
  expect(written()).toBe('não enviei')
})
