import type { Poe2Build } from '../../../../shared/poe2/build'
import { summariseBuild } from '../../../../shared/poe2/build/build-summary'
import type { ClaudeVersions } from '../../../../shared/poe2/claude-versions'
import { savedSelection } from '../../../../shared/poe2/build/build-view'
import type { Tab } from '../../../../shared/workspace-layout/tab-groups/tab-types'
import { defineFixture } from '../../component-fixtures/component-fixture'
import { pretendMain, type MainAnswers } from '../playing/pretend-main.fixture-data'
import { useAppStore } from '../../store'
import { atlasOwner } from '../atlas/atlas-owner'
import { useBuild } from '../build/current-build'
import { keptBuild } from '../build/kept-build.test-support'
import { tellKept, useKeptBuilds } from '../build/kept-builds'
import { usePoe2Preferences, type Poe2Preferences } from '../preferences/preferences-store'
import { BEGAN, CURSOR, pageOf, type Said } from './pretend-page.fixture-data'
import { queuePage, tellStatuses } from './pretend-queue.fixture-data'
import { DEFAULTS, type Poe2Language } from '../preferences/saved-preferences'
import { Poe2Shell } from '../shell/Poe2Shell'
import { useShellPlace } from '../shell/shell-place'
import type { TabId } from '../shell/tabs'
import { NO_CHAT_BUILDS, withMain, type ChatBuilds } from './chat-builds'
import { selectChat } from './chat-selection'
import type { ChatSelection } from './current-chat'
import { writeNewQuestion } from './new-question'
import { useCopiedItem } from '../copied-item/copied-item-store'
import { COMPANION_WORKSPACE_ID } from './companion-workspace'
import { ABOVE_THE_FIELD } from './above-the-field.fixture-data'
import { accessOptions, accessPage, prepareAccess, type AccessScene } from './access.fixture-data'
import { TALKS, type Talk } from './talks.fixture-data'
import { tellAnswer } from './pretend-answer.fixture-data'

// The whole app with conversations. Everything here is invented.

const build = (
  fileName: string,
  className: string,
  ascendancy: string,
  level: number
): Poe2Build => ({
  schemaVersion: 1,
  source: { kind: 'file', importedAt: `2026-01-05T12:${Math.min(level, 59)}:00Z`, fileName },
  character: { className, ascendancy, level, mainSocketGroup: 1, targetVersion: '0_1' },
  sets: {
    items: [{ id: '1', title: '', weaponSet: 1, slots: {}, jewelSockets: {}, runes: {} }],
    activeItemSetId: '1',
    skills: [{ id: '1', title: '', groups: [] }],
    activeSkillSetId: '1',
    trees: [],
    activeTreeIndex: 1,
    configs: [],
    activeConfigSetId: '1'
  },
  savedFileStats: { kind: 'saved-in-file', calculatedNow: false, stats: { Life: 1275 } },
  notes: { trust: 'untrusted-third-party', text: '' }
})
const WITCH = build('Bruxa de Fogo.xml', 'Witch', 'Infernalist', 42)
const MONK = build('Monge Gelado.xml', 'Monk', 'Invoker', 61)

/** What the program answers with no list of its own: only the families. */
const OPUS_OPTIONS = {
  models: ['fable', 'opus', 'sonnet', 'haiku'].map((id) => ({
    id,
    label: id.charAt(0).toUpperCase() + id.slice(1),
    isDefault: id === 'sonnet',
    efforts: ['low', 'medium', 'high', 'xhigh', 'max'].map((value) => ({ value, label: value })),
    supportsFastMode: id === 'opus'
  })),
  fastModeSupport: { supported: true },
  current: { model: 'opus', effort: 'high', fastMode: false }
}
const TOLD: ClaudeVersions = {
  usual: {
    fable: 'claude-fable-5-2',
    opus: 'claude-opus-5-6',
    sonnet: 'claude-sonnet-5-6',
    haiku: 'claude-haiku-5-5'
  },
  fast: {},
  chats: {}
}
const NOT_TOLD: ClaudeVersions = { usual: {}, fast: {}, chats: {} }

type Scene = {
  /** What the AI may do, and what it asks: see `access.fixture-data.ts`. */
  access?: AccessScene
  language: Poe2Language
  /** What Claude told of its versions, with Opus picked. */
  versions?: ClaudeVersions
  /** The one on the screen; the witch's without a word. */
  character?: Poe2Build | null
  selection?: ChatSelection
  /** The witch's conversation went on in another. */
  follows?: boolean
  history?: string
  spoilersHeard?: boolean
  twins?: boolean
  draft?: string
  /** The AI is at work on one more question. */
  tells?: typeof tellAnswer
  side?: 'chat' | 'tabs'
  /** What the app has to say meanwhile. */
  above?: keyof typeof ABOVE_THE_FIELD
  /** What waits for the AI to finish. */
  queue?: readonly string[]
  /** The conversations at work; `ended` finished with another on the screen. */
  others?: Readonly<Record<string, 'working' | 'ended'>>
  /** The last thing the person said, where a piece of the app goes by it. */
  asked?: string
  /** The notebook and the person's own phrases. */
  own?: Partial<Poe2Preferences>
  /** What is pressed once the page is there. */
  after?: (frame: HTMLElement) => Promise<void> | void
  /** What is said about `character`, in place of the witch's conversation. */
  talk?: readonly Said[]
  main?: MainAnswers
  tab?: TabId
}

function answers(
  talks: Record<string, Talk>,
  access: AccessScene | undefined,
  queue: readonly string[] = [],
  isOnOpus = false
) {
  return async ({ method, params }: { method: string; params?: unknown }): Promise<unknown> => {
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: only this fixture's own calls.
    const { sessionId = '', query = '' } = (params ?? {}) as Record<string, string>
    const said = talks[sessionId]?.said ?? []
    const page = () => ({
      ...accessPage(pageOf(sessionId, said), access),
      queuedMessages: queuePage(sessionId, queue)
    })
    const ok = (result: unknown) => ({ ok: true, id: '1', result, _meta: { runtimeId: 'here' } })
    switch (method) {
      case 'agentSession.history':
        return ok({ ok: true, page: page() })
      case 'agentSession.subscribe':
        return ok({ type: 'snapshot', sessionId, page: page(), fence: 1 })
      case 'agentSession.find': {
        const count = said.filter(([, text]) =>
          text.toLowerCase().includes(query.toLowerCase())
        ).length
        return ok({ totalMatches: count, match: null })
      }
      case 'agentSession.options':
        if (access) {
          return ok(accessOptions(access))
        }
        if (isOnOpus) {
          return ok(OPUS_OPTIONS)
        }
      // falls through
      default:
        return {
          ok: false,
          id: '1',
          error: { code: 'pretend', message: `not here: ${method}` },
          _meta: { runtimeId: 'here' }
        }
    }
  }
}

function prepare(scene: Scene): void {
  const { language, character = WITCH, talk } = scene
  const talks = { ...TALKS[language] }
  if (talk) {
    talks.witch = { label: talk[0]![1], character: '', said: talk }
  }
  const witch = talk && character ? character : WITCH
  const isFree = scene.access?.free === true
  const hasKey = scene.access?.key === true
  const ai = isFree ? 'opencode' : hasKey ? 'key' : 'claude'
  const agent = hasKey ? 'opencode2' : ai
  if (!scene.follows) {
    delete talks.next
  }
  const answer = answers(talks, scene.access, scene.queue, scene.versions !== undefined)
  Object.assign(window.api.runtime, {
    call: answer,
    subscribe: async (request: { method: string }, tell: (response: unknown) => void) => {
      if (request.method === 'agentSession.subscribe') {
        tell(await answer(request))
        if (scene.tells) {
          return scene.tells(language, CURSOR.epoch, tell)
        }
      }
      if (request.method === 'agentSession.subscribeStatus' && scene.others) {
        tellStatuses(scene.others, COMPANION_WORKSPACE_ID, tell, scene.asked)
      }
      return { unsubscribe: () => undefined }
    }
  })
  const files = window.api.fs
  Object.assign(files, {
    readFile: async () => {
      throw new Error('ENOENT')
    },
    writeFile: async () => undefined
  })
  Object.assign(window.api.app, { getFloatingTerminalCwd: async () => '/pretend' })
  Object.assign(window.api.preflight, {
    refreshAgents: async () => ({ agents: [agent] }),
    detectAgents: async () => [agent]
  })
  pretendMain({
    poe2Build: {
      getCurrent: async () => character,
      listKept: async () => useKeptBuilds.getState().kept
    },
    poe2Follow: { get: () => new Promise(() => {}) },
    poe2Version: { get: () => new Promise(() => {}) },
    ...prepareAccess(scene.access),
    ...(scene.above ? ABOVE_THE_FIELD[scene.above] : {}),
    ...scene.main,
    poe2Accounts: {
      get: async () => ({
        accounts: [
          {
            id: 'a',
            person: 'a',
            ai: 'claude',
            name: 'jogador@example.com',
            email: 'jogador@example.com',
            plan: 'pro',
            active: true,
            needsSignIn: false,
            old: false,
            limits: { fiveHours: null, week: null, readAt: null, state: 'unknown' },
            versions: scene.versions
          }
        ],
        withoutAccount: ['chatgpt']
      })
    }
  })
  useCopiedItem.setState({ state: null, seen: null })
  let chatBuilds: ChatBuilds = NO_CHAT_BUILDS
  const own = (of: Poe2Build | null, id: string, sessionId: string): void => {
    chatBuilds = withMain(chatBuilds, of && atlasOwner(of), { id, ai, sessionId })
  }
  own(null, '', 'general')
  own(MONK, 'monk', 'monk')
  own(witch, 'witch', 'older')
  own(witch, 'witch', scene.follows ? 'next' : 'witch')
  const heard = scene.spoilersHeard ? 'spoilers' : 'safe'
  usePoe2Preferences.setState({
    ...DEFAULTS,
    language,
    setupDone: true,
    readyToPlaySeen: true,
    ai,
    character: character ? 'build' : 'none',
    build: (character && summariseBuild(character)?.key) ?? '',
    chats: Object.fromEntries(Object.keys(talks).map((id) => [id, `${language}|${heard}|none`])),
    chatCharacters: Object.fromEntries(
      Object.entries(talks).map(([id, talk]) => [id, talk.character])
    ),
    chatFollows: scene.follows ? { next: 'witch' } : {},
    chatBuilds,
    aiOptions: hasKey
      ? { key: { model: 'deepseek/inventado' } }
      : scene.versions
        ? { claude: { model: 'opus', effort: 'high' } }
        : {},
    chatListOpen: scene.history === undefined ? null : true,
    // Said here too: told twice, the place below does not open the column again.
    chatOpen: scene.side !== 'tabs',
    ...scene.own
  })
  useBuild.setState({
    build: character,
    told: character && summariseBuild(character),
    selection: character && savedSelection(character),
    loaded: true
  })
  tellKept(
    [witch, MONK].map((one) =>
      keptBuild(one.character.className, {
        current: one === character,
        name: talk && one === witch ? 'Pretend Lich' : '',
        className: one.character.className,
        ascendancy: one.character.ascendancy,
        level: one.character.level,
        owner: atlasOwner(one)
      })
    )
  )
  const tabs = Object.entries(talks).map(([id, { label }], at): Tab => ({
    id: `tab-${id}`,
    entityId: id,
    groupId: 'group',
    worktreeId: COMPANION_WORKSPACE_ID,
    contentType: 'agent-session',
    agentSessionAgent: agent,
    label,
    customLabel: null,
    color: null,
    sortOrder: at,
    createdAt: BEGAN + at * 86_400_000
  }))
  useAppStore.setState({ unifiedTabsByWorktree: { [COMPANION_WORKSPACE_ID]: tabs } })
  selectChat(ai, scene.selection ?? { kind: 'main' })
  writeNewQuestion(scene.draft ?? '')
  useShellPlace.setState({
    tab: scene.tab ?? 'build',
    view: 'tabs',
    chatting: scene.side !== 'tabs'
  })
}

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

const scene = (told: Scene) =>
  defineFixture({
    setup: () => prepare(told),
    render: () => (
      <div style={{ position: 'fixed', inset: 0 }}>
        <Poe2Shell />
      </div>
    ),
    interact: async (frame) => {
      const ready = '.companion-composer, .welcome-layer'
      for (let turn = 0; turn < 200 && !frame.querySelector(ready); turn += 1) {
        await wait(100)
      }
      await wait(1500)
      const isWanted = told.history !== undefined
      if (isWanted && !frame.querySelector('.chat-list')) {
        // Where it does not fit beside, it opens over the conversation.
        frame.querySelector<HTMLElement>('.chat-top [data-item="history"]')?.click()
        await wait(300)
      }
      const search = frame.querySelector<HTMLInputElement>('.chat-search input')
      if (told.history && search) {
        const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
        set?.call(search, told.history)
        search.dispatchEvent(new Event('input', { bubbles: true }))
        await wait(800)
      }
      await told.after?.(frame)
    }
  })

const NEWER = build('Bruxa de Fogo.xml', 'Witch', 'Infernalist', 20)

export const conversation = scene({ language: 'pt' })
export const answering = scene({ language: 'pt', tells: tellAnswer })
export const conversationEnglish = scene({ language: 'en' })
export const followUp = scene({ language: 'pt', follows: true })
export const followUpEnglish = scene({ language: 'en', follows: true })
export const history = scene({ language: 'pt', history: '' })
export const historyEnglish = scene({ language: 'en', history: '' })
export const search = scene({ language: 'pt', history: 'resistencia' })
export const searchNothing = scene({ language: 'pt', history: 'zzz' })
export const readingEarlier = scene({ language: 'pt', selection: { kind: 'past', id: 'older' } })
export const readingOther = scene({ language: 'pt', selection: { kind: 'past', id: 'monk' } })
export const readingOtherEnglish = scene({
  language: 'en',
  selection: { kind: 'past', id: 'monk' }
})
export const otherBuild = scene({ language: 'pt', character: MONK })
export const withoutBuild = scene({ language: 'pt', character: null })
export const spoilersOff = scene({ language: 'pt', spoilersHeard: true })
export const twins = scene({ language: 'pt', character: NEWER })
export const fromZero = scene({
  language: 'pt',
  selection: { kind: 'new' },
  draft: 'Texto que eu ainda não enviei'
})

const openModels = async (frame: HTMLElement): Promise<void> => {
  const labels = [...frame.querySelectorAll<HTMLElement>('[data-composer-label]')]
  labels
    .find(({ textContent }) => textContent?.includes('Opus'))
    ?.closest('button')
    ?.click()
  await wait(600)
}
const told = (language: Poe2Language, isNew: boolean, more: Partial<Scene> = {}) =>
  scene({
    language,
    versions: TOLD,
    ...(isNew ? { selection: { kind: 'new' } as const } : {}),
    ...more
  })
export const modelBefore = told('pt', true)
export const modelBeforeList = told('pt', true, { after: openModels })
export const modelAfter = told('pt', false)
export const modelAfterList = told('pt', false, { after: openModels })
export const modelUnknownList = told('pt', true, { versions: NOT_TOLD, after: openModels })
export const modelBeforeEnglish = told('en', true, { after: openModels })
export const modelAfterEnglish = told('en', false, { after: openModels })
export const modelUnknownEnglish = told('en', true, { versions: NOT_TOLD, after: openModels })

// For the pages of RoomToRead.fixture.tsx.
export { build, scene }
