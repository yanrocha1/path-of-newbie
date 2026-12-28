// @vitest-environment happy-dom

import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import {
  companionChoicesKey,
  COMPANION_PREFERENCES_FILE
} from '../../../../shared/poe2/companion-choices'
import { readNativeChatComposerDraft } from '@/components/native-chat/drafts/native-chat-composer-draft-store'
import { structuredAgentSessionDraftScopeKey } from '@/components/native-chat/drafts/native-chat-draft-scope'
import { aiById } from '../ai/ai-registry'
import { COMPANION_WORKSPACE_ID } from './companion-workspace'

const mocks = vi.hoisted(() => ({
  begin: vi.fn(),
  options: vi.fn(async (): Promise<unknown> => ({ current: { permissionMode: 'full-access' } })),
  installed: vi.fn(async () => true),
  isKnown: false,
  tabs: [] as unknown[]
}))
vi.mock('@/lib/agent-session/launch/continuation/structured-agent-launch-settlement', () => ({
  beginStructuredAgentLaunchSettlement: mocks.begin
}))
vi.mock('@/runtime/native-chat/requests/structured-agent-session-call', () => ({
  callStructuredAgentSession: mocks.options
}))
vi.mock('./kept-chats', async (original) => ({
  ...(await original<object>()),
  useCompanionTabs: () => mocks.tabs,
  isChatWith: () => () => true
}))
vi.mock('./use-account', () => ({
  checkInstalled: mocks.installed,
  isKnownInstalled: () => mocks.isKnown,
  programRefused: vi.fn()
}))
vi.mock('./character-line', () => ({ useCharacterLine: () => null }))
vi.mock('@/store', () => ({
  useAppStore: {
    getState: () => ({ unifiedTabsByWorktree: { [COMPANION_WORKSPACE_ID]: mocks.tabs } })
  }
}))

// The app data, where the choices go before any AI starts.
const files = new Map<string, string>()
Object.assign(window, {
  api: {
    app: { getFloatingTerminalCwd: async () => '/pretend' },
    fs: {
      readFile: async ({ filePath }: { filePath: string }) => {
        if (!files.has(filePath)) {
          throw new Error('ENOENT')
        }
        return { content: files.get(filePath) }
      },
      writeFile: async ({ filePath, content }: { filePath: string; content: string }) =>
        void files.set(filePath, content)
    }
  }
})
const inFile = () => parsePreferences(files.get(`/pretend/${COMPANION_PREFERENCES_FILE}`) ?? null)

const { parsePreferences, usePoe2Preferences } = await import('../preferences/preferences-store')
const { useCompanionChat } = await import('./use-companion-chat')
const { newQuestion, writeNewQuestion } = await import('./new-question')
const { useBuild } = await import('../build/current-build')
const { selectChat } = await import('./chat-selection')
const { useAiAccess } = await import('../access/ai-access-store')
const { withMain } = await import('./chat-builds')
const { atlasOwner } = await import('../atlas/atlas-owner')
const claude = aiById('claude')
const MESSAGE = { text: 'E agora?', prints: [] }

afterEach(() => {
  cleanup()
  mocks.tabs = []
  mocks.isKnown = false
  vi.clearAllMocks()
  vi.useRealTimers()
  usePoe2Preferences.setState(parsePreferences(null))
  writeNewQuestion('')
})

async function begin(): Promise<{
  now: () => ReturnType<typeof useCompanionChat>
  settle: (outcome: object) => Promise<void>
}> {
  let settle: (outcome: object) => void = () => {}
  mocks.begin.mockReturnValue({
    sessionId: 'chat-one',
    settlement: new Promise((resolve) => void (settle = resolve))
  })
  const { result } = renderHook(() => useCompanionChat(claude))
  await act(async () => result.current.start(MESSAGE, {} as never))
  await vi.waitFor(() => expect(mocks.begin).toHaveBeenCalledOnce())
  return { now: () => result.current, settle: (outcome) => act(async () => settle(outcome)) }
}

it.each([
  ['failed', { kind: 'failed', error: new Error('refused') }],
  ['unconfirmed', { kind: 'visibility-unknown', sessionId: 'chat-one' }]
])('stops thinking at once when no conversation came: %s', async (status, outcome) => {
  const { now, settle } = await begin()
  expect(now()).toMatchObject({ status: 'starting', opening: MESSAGE })
  await settle(outcome)
  expect(now()).toMatchObject({ tab: null, status, opening: null })
})

it('leaves the first message in sight until the conversation that came shows it', async () => {
  const { now, settle } = await begin()
  usePoe2Preferences.setState((state) => ({ chats: { 'chat-one': companionChoicesKey(state) } }))
  mocks.tabs = [{ entityId: 'chat-one' }]
  await settle({ kind: 'visibility-unknown', sessionId: 'chat-one' })
  expect(now()).toMatchObject({ tab: { entityId: 'chat-one' }, opening: MESSAGE })
})

it('has the new conversation saved before its answer, so closing the app then loses nothing', async () => {
  await begin()
  await vi.waitFor(() =>
    expect(inFile().chatBuilds.builds['']).toMatchObject({ main: { claude: 'chat-one' } })
  )
  expect(inFile().chats).toHaveProperty('chat-one')
})

/** The conversation there is, about to be followed by another. */
function following(): { now: () => ReturnType<typeof useCompanionChat> } {
  selectChat('claude', { kind: 'main' })
  usePoe2Preferences.setState((state) => ({ chats: { old: companionChoicesKey(state) } }))
  mocks.tabs = [{ entityId: 'old' }]
  const { result } = renderHook(() => useCompanionChat(claude))
  expect(result.current.tab).toEqual({ entityId: 'old' })
  return { now: () => result.current }
}

it('asks again in a conversation that follows, and that one is the build’s own', async () => {
  const { now } = following()
  mocks.begin.mockReturnValue({ sessionId: 'next', settlement: new Promise(() => {}) })
  await act(async () => now().followUp(MESSAGE, {} as never, false))
  await vi.waitFor(() => expect(mocks.begin).toHaveBeenCalledOnce())
  expect(mocks.begin.mock.calls[0]?.[2]).toMatchObject({ prompt: MESSAGE.text })
  expect(usePoe2Preferences.getState()).toMatchObject({
    chatFollows: { next: 'old' },
    chatBuilds: { builds: { '': { main: { claude: 'next' } } } }
  })
})

it('keeps the old conversation and every word when the one that follows does not open', async () => {
  const { now } = following()
  mocks.begin.mockReturnValue({
    sessionId: 'next',
    settlement: Promise.resolve({ kind: 'failed', error: new Error('refused') })
  })
  await act(async () => now().followUp(MESSAGE, {} as never, false))
  await vi.waitFor(() => expect(now().status).toBe('failed'))
  expect(newQuestion()).toBe(MESSAGE.text)
  act(() => now().goBack?.())
  expect(now().tab).toEqual({ entityId: 'old' })
})

it('gives nothing to the build that came while the conversation of the other did not open', async () => {
  const { now } = following()
  let settle: (outcome: object) => void = () => {}
  mocks.begin.mockReturnValue({
    sessionId: 'next',
    settlement: new Promise((resolve) => void (settle = resolve))
  })
  await act(async () => now().followUp(MESSAGE, {} as never, false))
  await vi.waitFor(() => expect(mocks.begin).toHaveBeenCalledOnce())
  const show = (build: object | null) =>
    act(async () => {
      useBuild.setState({ build: build as never, loaded: true })
      usePoe2Preferences.setState({ character: build ? 'build' : 'none' })
    })
  await show({
    character: { className: 'Witch', ascendancy: 'None', level: 10 },
    source: { kind: 'file', fileName: 'other.xml', importedAt: 'then' },
    sets: [],
    notes: ''
  })
  await act(async () => settle({ kind: 'failed', error: new Error('refused') }))
  expect(newQuestion()).toBe('')
  const { builds } = usePoe2Preferences.getState().chatBuilds
  expect(Object.keys(builds)).toEqual([''])
  await show(null)
  expect(newQuestion()).toBe(MESSAGE.text)
  expect(builds['']?.main).toEqual({ claude: 'old' })
})

it.each([
  ['goes from the field for good once it arrived', true, ''],
  ['stays written while it did not arrive', false, MESSAGE.text]
])('%s', async (_what, delivered, left) => {
  writeNewQuestion(MESSAGE.text)
  const { settle } = await begin()
  expect(newQuestion()).toBe(MESSAGE.text)
  await settle({
    kind: 'structured',
    sessionId: 'chat-one',
    promptDeliveryResult: Promise.resolve({ delivered, failureNotified: false })
  })
  expect(newQuestion()).toBe(left)
})

it('has what the person was writing in the new conversation, when a button began it', async () => {
  const inChat = () =>
    readNativeChatComposerDraft(structuredAgentSessionDraftScopeKey('chat-one')).text
  writeNewQuestion('o que eu escrevia')
  const { settle } = await begin()
  expect(inChat()).toBe('o que eu escrevia')
  expect(newQuestion()).toBe('')
  await settle({ kind: 'failed', error: new Error('refused') })
  expect(inChat()).toBe('')
  expect(newQuestion()).toBe('o que eu escrevia')
})

it('gives the field back when the look for the program never answers, and a late answer asks nothing', async () => {
  vi.useFakeTimers()
  let found: (isThere: boolean) => void = () => {}
  mocks.installed.mockReturnValueOnce(new Promise((resolve) => void (found = resolve)))
  writeNewQuestion(MESSAGE.text)
  const { result } = renderHook(() => useCompanionChat(claude))
  await act(async () => result.current.start(MESSAGE, {} as never))
  expect(result.current.status).toBe('starting')
  await act(() => vi.advanceTimersByTimeAsync(60_000))
  expect(result.current).toMatchObject({ status: 'failed', opening: null })
  expect(newQuestion()).toBe(MESSAGE.text)
  await act(async () => found(true))
  expect(mocks.begin).not.toHaveBeenCalled()
  mocks.begin.mockReturnValue({ sessionId: 'again', settlement: new Promise(() => {}) })
  await act(async () => result.current.start(MESSAGE, {} as never))
  await act(() => vi.advanceTimersByTimeAsync(100))
  expect(mocks.begin).toHaveBeenCalledOnce()
})

it.each([
  ['asked for everything', async () => ({ current: { permissionMode: 'ask' } }), 'ask'],
  ['let it edit', async () => ({ current: { permissionMode: 'accept-edits' } }), 'accept-edits'],
  ['had full access', async () => ({ current: { permissionMode: 'full-access' } }), 'full-access'],
  ['does not say', () => Promise.reject(new Error('gone')), 'ask'],
  ['says nothing known', async () => ({ current: {} }), 'ask']
])(
  'goes on with no more access than the conversation before, which %s',
  async (_what, old, mode) => {
    useAiAccess.setState({
      state: { newChatMode: 'full-access', fullAccessTold: true, freeModelTold: true }
    })
    mocks.options.mockImplementationOnce(old)
    const { now } = following()
    mocks.begin.mockReturnValue({ sessionId: 'next', settlement: new Promise(() => {}) })
    await act(async () => now().followUp(MESSAGE, {} as never, false))
    await vi.waitFor(() => expect(mocks.begin).toHaveBeenCalledOnce())
    expect(mocks.begin.mock.calls[0]?.[2].launchOptions).toEqual({ permissionMode: mode })
  }
)

const made = (name: string) => ({
  character: { className: name, ascendancy: 'None', level: 10 },
  source: { kind: 'file', fileName: `${name}.xml`, importedAt: name },
  sets: [],
  notes: ''
})
const showBuild = (build: object | null) =>
  act(async () => {
    useBuild.setState({ build: build as never, loaded: true })
    usePoe2Preferences.setState({ character: build ? 'build' : 'none' })
  })

it.each([
  ['stays with the build it was of', made('Witch'), ''],
  ['goes along when there was no build', null, MESSAGE.text]
])(
  'asks nothing of a build that came while the message was leaving: it %s',
  async (_w, before, now) => {
    await showBuild(before)
    let found: (isThere: boolean) => void = () => {}
    mocks.installed.mockReturnValueOnce(new Promise((resolve) => void (found = resolve)))
    writeNewQuestion(MESSAGE.text)
    const { result } = renderHook(() => useCompanionChat(claude))
    await act(async () => result.current.start(MESSAGE, {} as never))
    await showBuild(made('Monk'))
    await act(async () => found(true))
    await vi.waitFor(() => expect(result.current).toMatchObject({ status: 'idle', opening: null }))
    expect(mocks.begin).not.toHaveBeenCalled()
    expect(newQuestion()).toBe(now)
    await showBuild(before)
    expect(newQuestion()).toBe(now === '' ? MESSAGE.text : '')
    await showBuild(null)
  }
)

const later = (ms: number) =>
  new Promise<boolean>((resolve) => void setTimeout(() => resolve(true), ms))

it('begins on a slow PC, where the build and the program each take long but come', async () => {
  vi.useFakeTimers()
  useBuild.setState({ build: null, loaded: false })
  usePoe2Preferences.setState({ character: 'build' })
  setTimeout(() => useBuild.setState({ loaded: true }), 30_000)
  mocks.installed.mockImplementationOnce(() => later(30_000))
  mocks.begin.mockReturnValue({ sessionId: 'slow', settlement: new Promise(() => {}) })
  const { result } = renderHook(() => useCompanionChat(claude))
  await act(async () => result.current.start(MESSAGE, {} as never))
  await act(() => vi.advanceTimersByTimeAsync(59_000))
  expect(result.current.status).toBe('starting')
  await act(() => vi.advanceTimersByTimeAsync(2_000))
  expect(mocks.begin).toHaveBeenCalledOnce()
})

it('begins once with a program already found, though looking for it again takes too long', async () => {
  vi.useFakeTimers()
  mocks.isKnown = true
  mocks.installed.mockImplementationOnce(() => later(60_000))
  mocks.begin.mockReturnValue({ sessionId: 'slow', settlement: new Promise(() => {}) })
  const { result } = renderHook(() => useCompanionChat(claude))
  await act(async () => result.current.start(MESSAGE, {} as never))
  await act(() => vi.advanceTimersByTimeAsync(120_000))
  expect(mocks.begin).toHaveBeenCalledOnce()
})

it('does not write again, in another build, what was given back when the look took too long', async () => {
  vi.useFakeTimers()
  await showBuild(made('Witch'))
  mocks.installed.mockImplementationOnce(() => later(60_000))
  writeNewQuestion(MESSAGE.text)
  const { result } = renderHook(() => useCompanionChat(claude))
  await act(async () => result.current.start(MESSAGE, {} as never))
  await act(() => vi.advanceTimersByTimeAsync(50_000))
  expect(result.current.status).toBe('failed')
  // Meanwhile they erased it, or sent it again.
  writeNewQuestion('')
  await showBuild(made('Monk'))
  await act(() => vi.advanceTimersByTimeAsync(20_000))
  await showBuild(made('Witch'))
  expect(newQuestion()).toBe('')
  await showBuild(null)
})

it('asks nothing of a build that came while the access of the conversation before was being read', async () => {
  let answer: (options: object) => void = () => {}
  mocks.options.mockImplementationOnce(() => new Promise((resolve) => void (answer = resolve)))
  const { now } = following()
  mocks.begin.mockReturnValue({ sessionId: 'next', settlement: new Promise(() => {}) })
  await act(async () => now().followUp(MESSAGE, {} as never, false))
  await vi.waitFor(() => expect(mocks.options).toHaveBeenCalledOnce())
  await showBuild(made('Monk'))
  await act(async () => answer({ current: { permissionMode: 'ask' } }))
  await vi.waitFor(() => expect(now()).toMatchObject({ status: 'idle', opening: null }))
  expect(mocks.begin).not.toHaveBeenCalled()
  await showBuild(null)
})

it('thinks only in the build the message was asked in, and is still there when that build comes back', async () => {
  await showBuild(made('Witch'))
  const { now, settle } = await begin()
  expect(now()).toMatchObject({ status: 'starting', opening: MESSAGE })
  await showBuild(made('Monk'))
  expect(now()).toMatchObject({ tab: null, status: 'idle', opening: null })
  await showBuild(made('Witch'))
  expect(now()).toMatchObject({ status: 'starting', opening: MESSAGE })
  await showBuild(made('Monk'))
  await settle({ kind: 'failed', error: new Error('refused') })
  expect(now()).toMatchObject({ status: 'idle', opening: null })
  await showBuild(made('Witch'))
  expect(now()).toMatchObject({ status: 'failed', opening: null })
  await showBuild(null)
})

it('begins in the build on the screen while the message of another one is still on its way', async () => {
  await showBuild(made('Witch'))
  const { now } = await begin()
  await showBuild(made('Monk'))
  mocks.begin.mockReturnValue({ sessionId: 'chat-two', settlement: new Promise(() => {}) })
  const other = { text: 'E esta?', prints: [] }
  await act(async () => now().start(other, {} as never))
  await vi.waitFor(() => expect(mocks.begin).toHaveBeenCalledTimes(2))
  expect(now()).toMatchObject({ status: 'starting', opening: other })
  await showBuild(made('Witch'))
  expect(now()).toMatchObject({ status: 'starting', opening: MESSAGE })
  await showBuild(null)
})

it('sends once, and thinks, while the app is in doubt of which build the conversation is', async () => {
  const doubted = { ...made('Witch'), character: { ...made('Witch').character, level: 5 } }
  const known = withMain(
    usePoe2Preferences.getState().chatBuilds,
    atlasOwner(made('Witch') as never),
    {
      id: 'before',
      ai: 'claude',
      sessionId: 'chat-before'
    }
  )
  usePoe2Preferences.setState({ chatBuilds: known })
  await showBuild({ ...doubted, source: { ...doubted.source, importedAt: 'later' } })
  writeNewQuestion(MESSAGE.text)
  const { now, settle } = await begin()
  // Saving the conversation gives the build a place of its own.
  expect(now()).toMatchObject({ status: 'starting', opening: MESSAGE })
  await act(async () => now().start(MESSAGE, {} as never))
  expect(mocks.begin).toHaveBeenCalledOnce()
  await settle({ kind: 'failed', error: new Error('refused') })
  expect(now()).toMatchObject({ status: 'failed', opening: null })
  await showBuild(null)
})

it('sends again after a build that took too long to be read', async () => {
  vi.useFakeTimers()
  useBuild.setState({ build: null, loaded: false })
  usePoe2Preferences.setState({ character: 'build' })
  const { result } = renderHook(() => useCompanionChat(claude))
  await act(async () => result.current.start(MESSAGE, {} as never))
  await act(() => vi.advanceTimersByTimeAsync(50_000))
  expect(result.current.status).toBe('failed')
  await showBuild(made('Witch'))
  await act(() => vi.advanceTimersByTimeAsync(1000))
  expect(result.current.status).not.toBe('starting')
  mocks.begin.mockReturnValue({ sessionId: 'again', settlement: new Promise(() => {}) })
  await act(async () => result.current.start(MESSAGE, {} as never))
  await act(() => vi.advanceTimersByTimeAsync(1000))
  expect(mocks.begin).toHaveBeenCalledOnce()
  await showBuild(null)
})
