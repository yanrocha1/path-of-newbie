// @vitest-environment happy-dom
import { expect, it, vi } from 'vitest'
import { chatPlace, NO_CHAT_BUILDS, withMain, type ChatBuilds } from '../chat/chat-builds'
import type { Poe2Build } from '../../../../shared/poe2/build'
import { atlasOwner } from '../atlas/atlas-owner'
import { keptBuild } from '../build/kept-build.test-support'
import { COMPANION_WORKSPACE_ID } from '../chat/companion-workspace'

const mocks = vi.hoisted(() => ({ tabs: [] as unknown[] }))
vi.mock('@/store', () => ({
  useAppStore: {
    getState: () => ({ unifiedTabsByWorktree: { [COMPANION_WORKSPACE_ID]: mocks.tabs } })
  }
}))
const { moveChats, withoutChat } = await import('./chat-moves')
const { usePoe2Preferences } = await import('../preferences/preferences-store')
const { useBuild } = await import('../build/current-build')
const { currentPlace } = await import('../chat/chat-place')

const old = keptBuild('Antiga').owner
const next = keptBuild('Nova').owner
const put = (saved: ChatBuilds, owner: typeof old, others: readonly string[], sessionId: string) =>
  withMain(saved, owner, { id: chatPlace(saved, owner, others).id, ai: 'claude', sessionId })

it('the conversation goes to the new build, and the old one goes on with another of its own', () => {
  const first = put(NO_CHAT_BUILDS, old, [], 'primeira')
  const both = put(first, old, [], 'segunda')
  const open = ['primeira', 'segunda']
  const left = withoutChat(both, { sessionId: 'segunda', ai: 'claude', open })
  const moved = put(left, next, old.exact, 'segunda')

  const oldPlace = chatPlace(moved, old, next.exact).id
  const newPlace = chatPlace(moved, next, old.exact).id
  expect(newPlace).not.toBe(oldPlace)
  expect(moved.builds[newPlace]).toMatchObject({ main: { claude: 'segunda' }, latest: 'segunda' })
  expect(moved.builds[oldPlace]).toMatchObject({ main: { claude: 'primeira' }, latest: 'primeira' })
  expect(moved.whose).toEqual({ primeira: oldPlace, segunda: newPlace })

  // And back again.
  const back = put(
    withoutChat(moved, { sessionId: 'segunda', ai: 'claude', open }),
    old,
    next.exact,
    'segunda'
  )
  expect(back.builds[oldPlace]!.main).toEqual({ claude: 'segunda' })
  expect(back.builds[newPlace]!.main).toEqual({})
})

const buildOf = (className: string, at: string, level: number): Poe2Build => ({
  schemaVersion: 1,
  source: { kind: 'file', importedAt: at, fileName: `${className}.xml` },
  character: { className, ascendancy: 'None', level, mainSocketGroup: 1, targetVersion: '0_1' },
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
  savedFileStats: { kind: 'saved-in-file', calculatedNow: false, stats: {} },
  notes: { trust: 'untrusted-third-party', text: '' }
})

it('in the middle of an answer the same conversation stays open, is of the new build and is on the disk before main forgets it', async () => {
  const before = buildOf('Witch', '2026-01-01T00:00:00.000Z', 40)
  const after = buildOf('Witch', '2026-01-02T00:00:00.000Z', 41)
  const chat = {
    id: 'tab',
    entityId: 'conversa',
    contentType: 'agent-session',
    agentSessionAgent: 'claude',
    createdAt: 1
  }
  mocks.tabs = [chat]
  const did: string[] = []
  const waiting = [{ id: 'a', sessionId: 'conversa', build: 'new' }]
  Object.assign(window, {
    api: {
      app: { getFloatingTerminalCwd: async () => '/pretend' },
      fs: {
        readFile: async () => {
          throw new Error('ENOENT')
        },
        writeFile: async ({ content }: { content: string }) =>
          void did.push(content.includes('"conversa"') ? 'saved' : 'other')
      },
      poe2Build: {
        getCurrent: async () => after,
        keepStage: async () => {},
        listKept: async () => [
          keptBuild('new', { current: true, owner: atlasOwner(after) }),
          keptBuild('old', { owner: atlasOwner(before) })
        ]
      },
      poe2UseBuild: {
        moves: async () => waiting,
        moved: async () => {
          did.push('moved')
          waiting.length = 0
        }
      }
    }
  })
  useBuild.setState({ build: before, loaded: true })
  usePoe2Preferences.setState({
    character: 'build',
    build: 'x',
    chatBuilds: put(NO_CHAT_BUILDS, atlasOwner(before), [], 'conversa')
  })
  const oldPlace = currentPlace().id
  await moveChats()
  const { chatBuilds } = usePoe2Preferences.getState()
  expect(currentPlace().id).not.toBe(oldPlace)
  expect(chatBuilds.builds[currentPlace().id]!.main).toEqual({ claude: 'conversa' })
  expect(chatBuilds.builds[oldPlace]!.main).toEqual({})
  expect(usePoe2Preferences.getState().chatCharacters.conversa).toBe('Lich · Nível 90')
  expect(mocks.tabs).toEqual([chat])
  expect(did.lastIndexOf('saved')).toBeGreaterThan(-1)
  expect(did.lastIndexOf('saved')).toBeLessThan(did.indexOf('moved'))
})
