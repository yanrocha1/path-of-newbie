import { beforeEach, expect, it, vi } from 'vitest'
import type { Poe2Build } from '../../../../shared/poe2/build'
import { atlasOwner } from '../atlas/atlas-owner'
import { useBuild } from '../build/current-build'
import { tellKept, useKeptBuilds } from '../build/kept-builds'
import { parsePreferences, usePoe2Preferences } from '../preferences/preferences-store'
import { chooseBuildChat, currentPlace, settleChat, makeMain } from './chat-place'
import { currentChat, type ChatSelection } from './current-chat'

vi.mock('@/store', () => ({ useAppStore: { getState: () => ({ unifiedTabsByWorktree: {} }) } }))

type Source = Poe2Build['source']
const file = (fileName: string, importedAt = fileName): Source => ({
  kind: 'file',
  fileName,
  importedAt
})
const link = (code: string): Source => ({
  kind: 'link',
  site: 'pobb.in',
  url: `https://pobb.in/${code}`,
  importedAt: code
})

/** Everything here is invented. */
function open(source: Source | null, level = 40, className = 'Witch'): void {
  const build = source && {
    source,
    character: { className, ascendancy: 'Infernalist', level },
    sets: { items: [], skills: [], trees: [] },
    notes: { trust: 'untrusted-third-party', text: '' }
  }
  useBuild.setState({ build: build as never, loaded: true })
  usePoe2Preferences.setState({
    character: build ? 'build' : 'none',
    build: build ? `${source.importedAt}-${level}` : ''
  })
}

let tabs: { entityId: string }[]
const MAIN: ChatSelection = { kind: 'main' }
const shown = (selection: ChatSelection = MAIN, ai: 'claude' | 'chatgpt' = 'claude') =>
  currentChat(
    tabs,
    { ai, selection, place: currentPlace().id, kept: useKeptBuilds.getState().kept },
    usePoe2Preferences.getState()
  )
const now = (): string | null => shown().chat?.entityId ?? null

/** The person writes the first message of a conversation. */
function begin(id: string, ai: 'claude' | 'chatgpt' = 'claude', key = 'pt|safe|none'): void {
  tabs.push({ entityId: id })
  usePoe2Preferences.setState(({ chats }) => ({ chats: { ...chats, [id]: key } }))
  makeMain(ai, id)
}

/** The app closes, at whatever moment, and opens again. */
function reopen(): void {
  const saved = JSON.stringify(usePoe2Preferences.getState())
  usePoe2Preferences.setState(parsePreferences(null))
  usePoe2Preferences.setState(parsePreferences(saved))
}

beforeEach(() => {
  tabs = []
  tellKept([])
  usePoe2Preferences.setState(parsePreferences(null))
  open(null)
})

it('keeps one conversation for each build and one without any, also after the app closes', () => {
  begin('general')
  open(file('bruxa.xml'))
  expect(now()).toBeNull()
  begin('witch')
  open(file('monge.xml'), 60, 'Monk')
  expect(now()).toBeNull()
  begin('monk')
  reopen()
  expect(now()).toBe('monk')
  open(file('bruxa.xml'))
  expect(now()).toBe('witch')
  open(null)
  expect(now()).toBe('general')
})

it('goes on with the same build at a higher level, saved again and again', () => {
  open(file('bruxa.xml', 'monday'), 40)
  begin('witch')
  open(file('bruxa (1).xml', 'tuesday'), 52)
  expect(now()).toBe('witch')
  settleChat('claude', 'witch')
  open(file('bruxa.xml', 'friday'), 71)
  expect(now()).toBe('witch')
})

it('asks before going on with a build by link, which has no name', () => {
  open(link('first'), 40)
  begin('by-link')
  open(link('first'), 45)
  expect(now()).toBe('by-link')

  open(link('second'), 50)
  expect(now()).toBeNull()
  const { twins } = currentPlace()
  expect(twins).toHaveLength(1)
  chooseBuildChat(twins[0]!)
  expect(now()).toBe('by-link')

  open(link('third'), 51)
  begin('another')
  expect(now()).toBe('another')
  open(link('first'), 45)
  expect(now()).toBe('by-link')
})

it('shows the conversation of the last build while the build is still being read', () => {
  open(file('bruxa.xml'))
  begin('witch')
  reopen()
  useBuild.setState({ build: null, loaded: false })
  expect(now()).toBe('witch')
})

it('goes on under another language, and closes only for what the AI cannot unhear', () => {
  begin('mine')
  usePoe2Preferences.setState({ language: 'en' })
  expect(now()).toBe('mine')
  usePoe2Preferences.setState({ chats: { mine: 'pt|spoilers|none' } })
  expect(shown()).toMatchObject({ chat: null, closed: { why: 'spoilers' } })
  usePoe2Preferences.setState({ spoilers: true })
  expect(now()).toBe('mine')
  usePoe2Preferences.setState({ forgets: 1 })
  expect(shown()).toMatchObject({ chat: null, closed: { why: 'forgot' } })
  expect(shown({ kind: 'past', id: 'mine' })).toMatchObject({
    chat: { entityId: 'mine' },
    reading: { why: 'forgot' }
  })
})

it('reads an old conversation, and only another build’s own cannot go on here', () => {
  open(file('bruxa.xml'))
  begin('older')
  begin('witch')
  open(null)
  begin('general')
  expect(shown({ kind: 'past', id: 'witch' }).reading).toEqual({
    why: 'other-build',
    label: expect.stringContaining('bruxa')
  })
  expect(shown({ kind: 'past', id: 'older' }).reading).toEqual({ why: 'earlier' })
  expect(shown({ kind: 'past', id: 'general' }).reading).toBeNull()
  expect(shown({ kind: 'past', id: 'deleted' }).chat?.entityId).toBe('general')
  expect(shown({ kind: 'new' })).toMatchObject({ chat: null, main: { entityId: 'general' } })
})

it('keeps each AI’s own conversation of the same build', () => {
  begin('with-claude')
  expect(shown(MAIN, 'chatgpt').chat).toBeNull()
  begin('with-chatgpt', 'chatgpt')
  expect(now()).toBe('with-claude')
  expect(shown(MAIN, 'chatgpt').chat?.entityId).toBe('with-chatgpt')
})

it('takes over what 0.3.0 saved: the last conversation goes on and none is lost', () => {
  const key = (rest: string): string => `pt|safe|${rest}`
  const chats = {
    first: key('none'),
    second: key('build|bruxa.xml-40'),
    third: key('build|bruxa.xml-40'),
    other: key('build|monge.xml-60')
  }
  const old = {
    setupDone: true,
    language: 'pt',
    character: 'build',
    build: 'with-numbers',
    buildId: 'bruxa.xml-40',
    chats,
    chatCharacters: { third: 'Infernalist · Nível 40' }
  }
  tabs = Object.keys(chats).map((entityId) => ({ entityId }))
  usePoe2Preferences.setState(parsePreferences(JSON.stringify(old)))
  open(file('bruxa.xml'))
  expect(now()).toBe('third')
  settleChat('claude', 'third')
  expect(usePoe2Preferences.getState()).toMatchObject({ chats, chatCharacters: old.chatCharacters })
  open(file('bruxa.xml', 'tomorrow'), 55)
  expect(now()).toBe('third')
  open(null)
  expect(now()).toBe('first')
  open(file('monge.xml'), 60, 'Monk')
  expect(now()).toBe('other')
})

it('gives the conversation of 0.3.0 to its build, however late that build is read', () => {
  const key = 'pt|safe|build|bruxa'
  tabs = [{ entityId: 'older' }, { entityId: 'last' }]
  usePoe2Preferences.setState({
    character: 'build',
    build: 'bruxa',
    chats: { older: key, last: key }
  })
  useBuild.setState({ build: null, loaded: false })
  expect(now()).toBe('last')
  settleChat('claude', 'last')
  expect(usePoe2Preferences.getState().chatBuilds.builds).toEqual({})
  open(file('bruxa.xml'))
  usePoe2Preferences.setState({ build: 'bruxa' })
  settleChat('claude', now()!)
  reopen()
  expect(now()).toBe('last')
})

it('lets a conversation without a build become the one of this build', () => {
  begin('general')
  open(file('bruxa.xml'))
  expect(shown({ kind: 'past', id: 'general' }).reading).toEqual({ why: 'earlier' })
})

it('never mixes two builds the person keeps, and says to which one a conversation belongs', () => {
  const keep = (): unknown => useBuild.getState().build && atlasOwner(useBuild.getState().build!)
  const list = (current: 'a' | 'b'): void =>
    tellKept(
      Object.entries(owners).map(([id, owner]) => ({ id, owner, current: id === current })) as never
    )
  // The same class, ascendancy and file name: only the list tells one from the other.
  const owners: Record<string, unknown> = {}
  open(file('bruxa.xml', '2026-01-01'))
  owners.a = keep()
  list('a')
  begin('first')
  open(file('bruxa.xml', '2026-01-02'), 90)
  owners.b = keep()
  list('b')
  expect(now()).toBeNull()
  begin('second')
  expect(now()).toBe('second')
  expect(shown({ kind: 'past', id: 'first' }).reading).toMatchObject({
    why: 'other-build',
    kept: 'a'
  })
  open(file('bruxa.xml', '2026-01-01'))
  list('a')
  expect(now()).toBe('first')
})
