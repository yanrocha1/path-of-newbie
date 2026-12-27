// @vitest-environment happy-dom
import { beforeEach, expect, it, vi } from 'vitest'
import { useAppStore } from '@/store'
import { COMPANION_WORKSPACE_ID } from '../chat/companion-workspace'
import { updatePreferences, usePoe2Preferences } from '../preferences/preferences-store'
import {
  dropFound,
  forgetLearning,
  keepAllFound,
  learnFromPast,
  stopLearning,
  useLearning
} from './learn'
import { ENOUGH_LETTERS, pastMessages } from './past-messages'

const PAGES = 400
const ROWS = 200
const asked: { sessionId: string; direction: string }[] = []

/** A conversation of eighty thousand rows, handed over page by page. */
function page({ sessionId, cursor }: { sessionId: string; cursor?: { sequence: number } }) {
  const at = cursor?.sequence ?? PAGES
  const items = Array.from({ length: ROWS }, (_, row) => ({
    itemId: `${at}.${row}`,
    body: {
      kind: 'message',
      role: row % 2 ? 'assistant' : 'user',
      blocks: [
        {
          type: 'text',
          text: `${sessionId} ${row % 2 ? 'a IA disse' : 'eu gosto de arco'} ${at}.${row}`
        }
      ]
    }
  }))
  const own = { epoch: 'e', sequence: at - 1 }
  return { ok: true, page: { items, hasOlder: at > 1, window: { nextCursor: own } } }
}

beforeEach(() => {
  asked.length = 0
  useLearning.setState({ now: { is: 'rest' } })
  vi.stubGlobal('api', {
    app: { getFloatingTerminalCwd: async () => '/data' },
    fs: { readFile: async () => ({ content: '{}' }), writeFile: async () => {} },
    runtime: {
      call: async ({ params }: { params: { sessionId: string; direction: string } }) => {
        asked.push(params)
        if (params.sessionId === 'broken') {
          throw new Error('gone')
        }
        return { ok: true, id: '1', result: page(params), _meta: { runtimeId: 'here' } }
      }
    }
  })
  const tab = (entityId: string, createdAt: number) => ({
    id: `tab-${entityId}`,
    entityId,
    contentType: 'agent-session',
    agentSessionAgent: 'claude',
    createdAt
  })
  useAppStore.setState({
    unifiedTabsByWorktree: {
      [COMPANION_WORKSPACE_ID]: [tab('old', 1), tab('hidden', 4), tab('broken', 3), tab('last', 2)]
    }
  } as never)
  updatePreferences({ notes: null, noteAbout: {}, erased: [], learnChats: ['hidden'], forgets: 0 })
})

it('reads only the person’s words of a very long past, the newest first, and stops when it has enough', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const said = await pastMessages()
  expect(said[0]).toBe('last eu gosto de arco 400.198')
  expect(said.some((text) => /a IA disse|hidden/.test(text))).toBe(false)
  const letters = said.join('').length
  expect(letters).toBeGreaterThanOrEqual(ENOUGH_LETTERS)
  expect(letters).toBeLessThan(ENOUGH_LETTERS * 1.2)
  expect(asked.length).toBeLessThan(40)
})

it('reads nothing from before a "forget me"', async () => {
  updatePreferences({ forgets: 1, chats: { last: 'pt|safe|none|forgot-1' } })
  const said = await pastMessages()
  expect(said.every((text) => text.startsWith('last'))).toBe(true)
})

it('keeps nothing until the person says so, and only what they left', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const past = [
    'eu odeio trocar de arma toda hora',
    'gosto de respostas curtas viu',
    ...Array.from({ length: 60 }, (_, at) => `pergunta ${at} ${'sobre dano '.repeat(40)}`)
  ]
  let questions = 0
  await learnFromPast({
    read: async () => past,
    ask: async () => {
      questions += 1
      if (questions > 1) {
        throw new Error('the free AI is full')
      }
      return 'bothered | Odeia trocar de arma toda hora | 1\nprefer | Gosta de respostas curtas | 2'
    }
  })
  expect(questions).toBeGreaterThan(1)
  expect(useLearning.getState().now).toMatchObject({ is: 'found', isPartial: true })
  expect(usePoe2Preferences.getState().notes).toBeNull()
  dropFound('Gosta de respostas curtas')
  keepAllFound()
  expect(usePoe2Preferences.getState().notes).toEqual(['Odeia trocar de arma toda hora'])
  expect(useLearning.getState().now).toEqual({ is: 'kept', count: 1 })
})

it('shows nothing it found when it was stopped while the hidden conversation was being erased', async () => {
  await learnFromPast({
    read: async () => ['eu odeio trocar de arma toda hora'],
    ask: async () => {
      forgetLearning()
      return 'bothered | Odeia trocar de arma toda hora | 1'
    }
  })
  expect(useLearning.getState().now).toEqual({ is: 'rest' })
})

it('stops when asked, and keeps nothing', async () => {
  const going = learnFromPast({
    read: async () => ['eu odeio trocar de arma toda hora'],
    ask: (_question, signal) =>
      new Promise((_, reject) =>
        signal.addEventListener('abort', () => reject(signal.reason), { once: true })
      )
  })
  await vi.waitFor(() => expect(useLearning.getState().now.is).toBe('asking'))
  stopLearning()
  await going
  expect(useLearning.getState().now).toEqual({ is: 'rest' })
  expect(usePoe2Preferences.getState().notes).toBeNull()
})

it('leaves out what was only a suggestion of the app', async () => {
  const { isSuggested, suggestedMark } = await import('../../../../shared/poe2/notebook/suggested')
  const [first] = await pastMessages()
  updatePreferences({ suggested: [suggestedMark(first!)!] })
  const said = await pastMessages()
  expect(said.length).toBeGreaterThan(0)
  expect(said).not.toContain(first)
  updatePreferences({ suggested: [] })
  // Without words of their own there is nothing to mark, so a long paste is never taken for one.
  expect(suggestedMark('')).toBeNull()
  expect(isSuggested([], '')).toBe(false)
})
