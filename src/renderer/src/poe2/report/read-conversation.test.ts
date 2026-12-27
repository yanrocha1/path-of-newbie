import { beforeEach, expect, it, vi } from 'vitest'
import { companionChoicesKey } from '../../../../shared/poe2/companion-choices'
import { learningQuestion } from '../../../../shared/poe2/notebook/learning'
import { aiById } from '../ai/ai-registry'
import { COMPANION_WORKSPACE_ID } from '../chat/companion-workspace'
import { selectChat } from '../chat/chat-selection'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { readConversation } from './read-conversation'

const { tabs, history } = vi.hoisted(() => ({
  tabs: { current: {} as Record<string, unknown[]> },
  history: vi.fn(
    async (_target: unknown, _method: string, { sessionId }: { sessionId: string }) => ({
      page: {
        items: [
          {
            body: {
              kind: 'message',
              role: 'user',
              blocks: [{ type: 'text', text: `em ${sessionId}` }]
            }
          }
        ]
      }
    })
  )
}))
vi.mock('@/store', () => ({
  useAppStore: { getState: () => ({ unifiedTabsByWorktree: tabs.current }) }
}))
vi.mock('@/runtime/native-chat/requests/structured-agent-session-call', () => ({
  callStructuredAgentSession: history
}))

beforeEach(() => {
  history.mockClear()
  usePoe2Preferences.setState({ ai: 'chatgpt' })
  const key = companionChoicesKey(usePoe2Preferences.getState())
  usePoe2Preferences.setState({ chats: { antiga: 'other choices', ultima: key } })
  tabs.current = {
    [COMPANION_WORKSPACE_ID]: ['antiga', 'ultima'].map((entityId) => ({
      id: entityId,
      entityId,
      contentType: 'agent-session',
      agentSessionAgent: aiById('chatgpt').agent
    }))
  }
})

it('reads the conversation on screen, not the last one', async () => {
  selectChat('chatgpt', { kind: 'past', id: 'antiga' })
  expect(await readConversation()).toEqual([{ from: 'person', text: 'em antiga' }])
  selectChat('chatgpt', { kind: 'main' })
  expect(await readConversation()).toEqual([{ from: 'person', text: 'em ultima' }])
})

it('reads none while the screen shows a new one', async () => {
  selectChat('chatgpt', { kind: 'new' })
  expect(await readConversation()).toEqual([])
  expect(history).not.toHaveBeenCalled()
})

it('leaves the block of a suggested swap out of what the AI said', async () => {
  const text = 'Troque o anel.\n```poe2-swap\n{"kind":"item","slot":"ring1"}\n```'
  history.mockResolvedValueOnce({
    page: {
      items: [{ body: { kind: 'message', role: 'assistant', blocks: [{ type: 'text', text }] } }]
    }
  })
  selectChat('chatgpt', { kind: 'main' })
  expect(await readConversation()).toEqual([{ from: 'ai', text: 'Troque o anel.' }])
})

it('leaves out the block that an interrupted answer left open', async () => {
  const text = 'Comece aqui.\n```poe2-atlas\n{"tree":1,"note":"uma\ncoisa","steps":[{"poi'
  const turnScope = { kind: 'turn', turnItemId: 'turn' }
  history.mockResolvedValueOnce({
    page: {
      items: [
        { itemId: 'turn', body: { kind: 'turn', state: 'interrupted', outcome: 'cancellation' } },
        {
          itemId: 'answer',
          turnScope,
          body: { kind: 'message', role: 'assistant', blocks: [{ type: 'text', text }] }
        }
      ]
    }
  } as never)
  selectChat('chatgpt', { kind: 'main' })
  expect(await readConversation()).toEqual([{ from: 'ai', text: 'Comece aqui.' }])
})

it('takes nothing of the conversation in which the app learned for the notebook', async () => {
  const said = (role: string, text: string) => ({
    body: { kind: 'message', role, blocks: [{ type: 'text', text }] }
  })
  history.mockResolvedValueOnce({
    page: {
      items: [
        said('user', learningQuestion(['odeio trocar de arma'])),
        said('assistant', 'bothered | Odeia trocar de arma | 1')
      ]
    }
  } as never)
  selectChat('chatgpt', { kind: 'main' })
  expect(await readConversation()).toEqual([])
})
