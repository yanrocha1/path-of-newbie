// @vitest-environment happy-dom
// What the person sees when our filter refuses a new conversation: the companion's own screen and launch.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createElement, type ComponentType } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { closeWindow, openWindow, SENTENCES } from './filtered-window.test-fixture'

const picked = vi.hoisted(() => ({ launchOptions: {} as Record<string, string> }))
const nothing = vi.hoisted(() => () => null)
vi.mock('@/poe2/chat/use-account', () => ({
  useAccount: () => ({ blocked: null, begun: false, installed: true, signedIn: true }),
  checkInstalled: async () => true,
  isKnownInstalled: () => true,
  programRefused: () => {}
}))
vi.mock('@/poe2/chat/use-launch-options', () => ({ useLaunchOptions: () => picked }))
vi.mock('@/poe2/chat/AccountConnect', () => ({ AccountConnect: nothing }))
vi.mock('@/poe2/chat/accounts/AccountPicker', () => ({ AccountPicker: nothing }))
vi.mock('@/poe2/chat/compose/OptionPickers', () => ({ OptionPickers: nothing }))
vi.mock('@/poe2/chat/compose/ComposeNote', () => ({ ComposeNote: nothing }))
vi.mock('@/poe2/access/AccessPicker', () => ({ AccessPicker: nothing }))
vi.mock('@/poe2/access/ai-access-store', async (original) => ({
  ...(await original<object>()),
  useAiAccessRead: () => null
}))
vi.mock('@/poe2/chat/FaceChoice', () => ({ FaceChoice: nothing }))
vi.mock('@/poe2/chat/TwinChats', () => ({ TwinChats: nothing }))
vi.mock('@/poe2/chat/compose/ComposeField', () => ({
  ComposeField: (props: { value: string; canSend: boolean; onSend: () => void }) =>
    createElement('button', { disabled: !props.canSend, onClick: props.onSend }, props.value)
}))

type Message = { text: string; prints: readonly object[]; files?: readonly object[] }
type Chat = { status: string; start: (message: Message, options: object) => void }
const { Welcome } = await vi.importActual<{ Welcome: ComponentType<{ ai: object; chat: Chat }> }>(
  '@/poe2/chat/Welcome'
)
const { useCompanionChat } = await vi.importActual<{ useCompanionChat: (ai: object) => Chat }>(
  '@/poe2/chat/use-companion-chat'
)
const { aiById } = await vi.importActual<{ aiById: (id: string) => object }>(
  '@/poe2/ai/ai-registry'
)
const { newQuestion, newQuestionScope, writeNewQuestion } = await vi.importActual<{
  newQuestion: () => string
  newQuestionScope: () => string
  writeNewQuestion: (text: string) => void
}>('@/poe2/chat/new-question')
const { readAttachedFiles, setAttachedFiles } = await vi.importActual<{
  readAttachedFiles: (scope: string) => readonly object[]
  setAttachedFiles: (scope: string, files: readonly object[]) => void
}>('@/poe2/chat/compose/attached-files')
const { readPrints, setPrints } = await vi.importActual<{
  readPrints: (scope: string) => readonly object[]
  setPrints: (scope: string, prints: readonly object[]) => void
}>('@/poe2/chat/compose/prints')
const { useAiAccess } = await vi.importActual<{
  useAiAccess: { setState: (change: { next: string | null }) => void }
}>('@/poe2/access/ai-access-store')
const { updatePreferences } = await vi.importActual<{
  updatePreferences: (change: { language: 'pt' | 'en' }) => void
}>('@/poe2/preferences/preferences-store')

const WORDS = 'important words'
const FILE = {
  id: 'f',
  name: 'note.txt',
  kept: { path: '/kept/note.txt', kind: 'text', bytes: 1 }
}
const PRINT = { id: 'p', path: '/kept/print.png' }
let begun: unknown[] = []
let chat: Chat

beforeEach(() => {
  begun = openWindow().begun
})
afterEach(() => {
  cleanup()
  writeNewQuestion('')
  setAttachedFiles(newQuestionScope(), [])
  setPrints(newQuestionScope(), [])
  useAiAccess.setState({ next: null })
  closeWindow()
})

function show(ai: string): () => void {
  const Companion = () => {
    chat = useCompanionChat(aiById(ai))
    return createElement(Welcome, { ai: aiById(ai), chat })
  }
  const { rerender } = render(createElement(Companion))
  return () => rerender(createElement(Companion))
}
const settled = (status: string) => vi.waitFor(() => expect(chat.status).toBe(status))
async function send(status = 'failed'): Promise<void> {
  await act(async () => void fireEvent.click(screen.getByRole('button', { name: /words/ })))
  await act(() => settled(status))
}
const read = () => screen.getByRole('status').textContent

const HINTS = {
  pt: { again: 'Tente enviar de novo', change: 'Mude essa escolha' },
  en: { again: 'Try sending it again', change: 'Change that choice' }
}
const CAUSES = [
  ['claude', { effort: 'everything' }, null, 'value'],
  ['claude', {}, 'full-access', 'untold'],
  ['opencode', { model: 'opencode/paid' }, null, 'free'],
  ['key', { model: 'other/one' }, null, 'key'],
  ['claude', { serviceTier: 'priority' }, null, 'speed']
] as const

it.each(
  (['pt', 'en'] as const).flatMap((language) =>
    CAUSES.map(([ai, options, mode, why]) => ({ language, ai, options, mode, why }))
  )
)('says why in $language and keeps the words once: $why', async (one) => {
  updatePreferences({ language: one.language })
  picked.launchOptions = { ...one.options }
  useAiAccess.setState({ next: one.mode })
  writeNewQuestion(WORDS)
  setAttachedFiles(newQuestionScope(), [FILE])
  setPrints(newQuestionScope(), [PRINT])
  const redraw = show(one.ai)
  for (let time = 0; time < 2; time++) {
    await send()
    expect(newQuestion()).toBe(WORDS)
    expect(readAttachedFiles(newQuestionScope())).toEqual([FILE])
    expect(readPrints(newQuestionScope())).toEqual([PRINT])
    expect(read()).toContain(SENTENCES[one.language][one.why])
    expect(read()).toContain(HINTS[one.language].change)
    expect(read()).not.toContain(HINTS[one.language].again)
  }
  expect(begun).toEqual([])

  // With another choice it leaves, once. The filter takes no picture the app did not keep.
  act(() => setPrints(newQuestionScope(), []))
  picked.launchOptions = {}
  act(() => useAiAccess.setState({ next: null }))
  redraw()
  await send('unconfirmed')
  const said = JSON.stringify(Object(begun[0]).firstMessage)
  expect(said.split(WORDS)).toHaveLength(2)
  expect(said.split('note.txt')).toHaveLength(2)
})

it('gives back what a button asked beside the other words that were there, each once', async () => {
  updatePreferences({ language: 'pt' })
  picked.launchOptions = { effort: 'everything' }
  writeNewQuestion('my own words')
  setAttachedFiles(newQuestionScope(), [FILE])
  show('claude')
  await act(async () => chat.start({ text: WORDS, prints: [] }, picked.launchOptions))
  await act(() => settled('failed'))
  expect(newQuestion()).toBe(`my own words\n\n${WORDS}`)
  expect(readAttachedFiles(newQuestionScope())).toEqual([FILE])
})
