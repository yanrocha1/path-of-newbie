// @vitest-environment happy-dom
import { act, cleanup, renderHook } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { createMemoryNativeChatComposerDraftStorage } from '@/components/native-chat/drafts/native-chat-composer-draft-storage'
import type { ChatSelection } from './current-chat'

beforeEach(() => {
  cleanup()
  vi.resetModules()
  localStorage.clear()
})

/** What the next opening begins with, when the app falls: only what the drafts' own store has. */
async function afterReopening(wrote: string, selected: ChatSelection): Promise<ChatSelection> {
  const saved = createMemoryNativeChatComposerDraftStorage()
  const open = async () => {
    vi.resetModules()
    localStorage.clear()
    const drafts =
      await import('@/components/native-chat/drafts/native-chat-composer-draft-storage')
    drafts.setNativeChatComposerDraftStorageForTests(saved)
    return { ...(await import('./chat-selection')), ...(await import('./new-question')) }
  }
  const before = await open()
  before.selectChat('claude', selected)
  before.writeNewQuestion(wrote)
  const after = await open()
  const { result } = renderHook(() => {
    after.useReturnToNewQuestion('claude')
    return after.useChatSelection('claude')
  })
  await act(async () => void (await new Promise((resolve) => setTimeout(resolve, 20))))
  return result.current
}

it('opens again in the new conversation that was being written, and in what it follows', async () => {
  expect(await afterReopening('e agora?', { kind: 'new', follows: 'old' })).toEqual({
    kind: 'new',
    follows: 'old'
  })
})

it.each<[string, string, ChatSelection]>([
  ['nothing was written', '', { kind: 'new' }],
  ['the person had gone back to the other', 'e agora?', { kind: 'main' }]
])('opens in the conversation there was when %s', async (_why, wrote, selected) => {
  expect(await afterReopening(wrote, selected)).toEqual({ kind: 'main' })
})
