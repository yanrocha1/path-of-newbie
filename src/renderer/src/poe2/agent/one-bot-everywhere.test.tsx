// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import {
  readGlanceSnapshot,
  type GlanceView,
  type WindowsReport
} from '../../../../shared/poe2/windows/glance'
import { parsePreferences, usePoe2Preferences } from '../preferences/preferences-store'

const mocks = vi.hoisted(() => ({ tab: null as unknown }))
vi.mock('../chat/use-companion-chat', () => ({
  useCompanionChat: () => ({ tab: mocks.tab, status: 'idle', reading: null, opening: null })
}))
vi.mock('../chat/use-chat-list-place', () => ({
  useChatListPlace: () => ({ shown: false, place: 'beside', toggle() {}, closeOver() {} })
}))
vi.mock('../chat/use-follow-up', () => ({ useWatchedChat() {}, lastQuestionOf: () => null }))
vi.mock('../chat/use-account', () => ({ useAccount: () => ({}) }))
vi.mock('../chat/use-launch-options', () => ({ useLaunchOptions: () => ({ launchOptions: {} }) }))
vi.mock('../chat/ChatHistory', () => ({ ChatHistory: () => null }))
vi.mock('../chat/AccountConnect', () => ({ AccountConnect: () => null }))
vi.mock('../shell/AppNotices', () => ({ AppNotices: () => null }))
vi.mock('../windows/question-place', () => ({ useQuestionPlace: () => ({}) }))
vi.mock('../windows/waiting-card', () => ({ useWaitingCard: () => null }))
vi.mock('../playing/use-playing', () => ({ usePlaying: () => ({ view: null, act() {} }) }))
vi.mock('../chat/Conversation', async () => {
  const { AnswerLine } = await import('../chat/AnswerLine')
  const { Thinking } = await import('../chat/Thinking')
  return {
    Conversation: () => (
      <>
        <AnswerLine>done</AnswerLine>
        <Thinking startedAt={null} />
      </>
    )
  }
})
vi.mock('../chat/Welcome', async () => {
  const { FaceChoice } = await import('../chat/FaceChoice')
  return { Welcome: () => <FaceChoice /> }
})

const { ChatPanel } = await import('../chat/ChatPanel')
const { ShellBar } = await import('../shell/ShellBar')
const { WindowsFeed } = await import('../windows/WindowsFeed')
const { useWindows } = await import('../windows/windows-store')
const { MiniView } = await import('../glance/MiniView')

const publish = vi.fn(async (_report: WindowsReport) => {})

beforeEach(() => {
  publish.mockClear()
  vi.stubGlobal('poe2Glance', { ask: vi.fn(), act: vi.fn() })
  vi.stubGlobal('api', {
    ...window.api,
    poe2Windows: {
      publish,
      get: () => new Promise(() => {}),
      change: async () => {},
      onAsked: () => () => {},
      onPlaying: () => () => {},
      onChanged: () => () => {},
      onOpenChat: () => () => {}
    }
  })
  // As a file of 0.12.0 has it: the conversation kept the bot it began with.
  usePoe2Preferences.setState(
    parsePreferences(
      JSON.stringify({
        setupDone: true,
        agentFace: 'newbie',
        agentName: 'Coruja',
        chatFaces: { 'chat-one': 'newbie' }
      })
    )
  )
  useWindows.setState({ state: { secondOpen: true, miniShown: true } as never })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const app = (): HTMLElement =>
  render(
    <>
      <ShellBar onConnectAi={() => {}} />
      <ChatPanel onChooseAi={() => {}} />
      <WindowsFeed />
    </>
  ).container
const drawn = (place: Element): string[] =>
  [...place.querySelectorAll<HTMLElement>('.po-drawing')].map(
    ({ style }) => /(\w+)\.webp/.exec(style.backgroundImage)?.[1] ?? '?'
  )
const smallWindow = (): HTMLElement => {
  const { shown } = publish.mock.lastCall![0]
  const view: GlanceView = {
    snapshot: readGlanceSnapshot(shown),
    language: 'pt',
    opacity: 90,
    clicksPass: false,
    alwaysPass: false,
    shortcut: 'F8',
    shortcutTaken: false,
    copied: null,
    lastCopied: null,
    secondChat: true,
    question: { id: 'question-1', text: '', state: null, elsewhere: null }
  }
  return render(<MiniView {...view} />).container
}

it('changes the bot and its name everywhere at once, with an old conversation open', () => {
  mocks.tab = { entityId: 'chat-one', label: 'Anel' }
  const page = app()
  const answers = [...page.querySelectorAll('.poe2-answer-line')]
  expect(answers).toHaveLength(2)
  expect(drawn(page)).toEqual(['owl', 'owl', 'owl'])

  act(() => usePoe2Preferences.setState({ agentFace: 'toad', agentName: 'Sapo' }))

  expect(drawn(page)).toEqual(['toad', 'toad', 'toad'])
  expect([...page.querySelectorAll('.poe2-answer-line')]).toEqual(answers)
  expect(answers.map((line) => line.querySelector('b')?.textContent)).toEqual(['Sapo', 'Sapo'])
  expect(page.textContent).not.toContain('Coruja')
  const mini = smallWindow()
  expect(drawn(mini)).toEqual(['toad'])
  expect(mini.querySelector('.who')?.textContent).toBe('Sapo')
})

it('is the same bot when it is picked in a new conversation', () => {
  mocks.tab = null
  const page = app()
  fireEvent.click(screen.getByRole('button', { name: 'Sapo de coroa, satisfeito' }))
  expect(usePoe2Preferences.getState().agentFace).toBe('toad')
  expect(drawn(page.querySelector('.po-bar')!)).toEqual(['toad'])
  expect(drawn(page.querySelector('.living-face')!)).toEqual(['toad'])
  expect(drawn(smallWindow())).toEqual(['toad'])
})
