// @vitest-environment happy-dom
import { beforeEach, expect, it, vi } from 'vitest'
import {
  readNativeChatComposerDraft,
  updateNativeChatComposerDraft
} from '@/components/native-chat/drafts/native-chat-composer-draft-store'
import {
  createMemoryNativeChatComposerDraftStorage,
  setNativeChatComposerDraftStorageForTests
} from '@/components/native-chat/drafts/native-chat-composer-draft-storage'
import { clearNativeChatComposerDraftsForTests } from '@/components/native-chat/drafts/native-chat-draft-reset'
import { companionChoicesKey } from '../../../../shared/poe2/companion-choices'
import { madeUpAtlas } from '../../../../shared/poe2/atlas/made-up-atlas.test-fixture'
import type { Poe2Build } from '../../../../shared/poe2/build'
import { answerAtlas } from '../atlas/atlas-answers'
import { useAtlasData } from '../atlas/atlas-data'
import { changeAtlas, treeProgress } from '../atlas/atlas-progress'
import { NO_PROFILE } from '../atlas/atlas-saved'
import { currentAtlas } from '../atlas/atlas-store'
import { pointsFile, pretendPointsFile } from '../atlas/pretend-points-file.test-support'
import { useCampaign } from '../atlas/campaign'
import { readPrints, setPrints } from '../chat/compose/prints'
import { hasDrafts } from '../chat/unsent-drafts'
import { keepAiToldOfAtlas } from '../atlas/tell-atlas'
import { useBuild } from '../build/current-build'
import {
  isForgetUnfinished,
  resetPreferences,
  savePreferences,
  updatePreferences,
  usePoe2Preferences
} from '../preferences/preferences-store'
import { useShellPlace } from '../shell/shell-place'
import { useLive } from '../playing/live-character'
import { forgetMe } from './forget-me'
import type { StorageCopy } from './storage-copy'

const disk = vi.hoisted(() => ({
  copy: null as StorageCopy | null,
  lastKept: null as StorageCopy | null
}))
vi.mock('./storage-copy', () => ({
  keepStorageCopy: async (copy: StorageCopy) => {
    disk.lastKept = copy
    disk.copy = disk.copy && copy
  },
  readStorageCopy: async () => disk.copy,
  dropStorageCopy: async () => {}
}))

const written: string[] = []
const eraseCopies = vi.fn(async () => true)
const writeFile = vi.fn(async ({ content }: { content: string }) => void written.push(content))

beforeEach(() => {
  written.length = 0
  eraseCopies.mockReset().mockResolvedValue(true)
  localStorage.clear()
  vi.stubGlobal('api', {
    app: { getFloatingTerminalCwd: async () => 'C:/data' },
    fs: {
      readFile: async () => {
        throw new Error('ENOENT')
      },
      writeFile
    },
    poe2Forget: { eraseCopies }
  })
  pretendPointsFile()
  usePoe2Preferences.setState({
    nickname: 'Someone',
    agentName: 'Brasa',
    aboutMe: 'words about me',
    notes: ['a note about me'],
    noteAbout: { mark1: { kind: 'play', by: 'ai', at: 1, times: 1, isNew: true } },
    erased: ['+.mark2'],
    asks: ['my phrase'],
    asksRefused: ['+.mark3'],
    suggested: ['mark4'],
    forgets: 0,
    storageRenewed: false
  })
})

it('saves the cleared choices before the copies are erased', async () => {
  const before = companionChoicesKey(usePoe2Preferences.getState())
  eraseCopies.mockImplementation(async () => {
    expect(JSON.parse(written.at(-1)!)).toMatchObject({ nickname: '', aboutMe: '', forgets: 1 })
    return true
  })
  expect(await forgetMe()).toBe(true)
  expect(eraseCopies).toHaveBeenCalledOnce()
  expect(written.join()).not.toMatch(
    /Someone|Brasa|words about me|a note about me|my phrase|mark\d/
  )
  expect(companionChoicesKey(usePoe2Preferences.getState())).not.toBe(before)
})

it('says when something may have stayed', async () => {
  eraseCopies.mockResolvedValue(false)
  expect(await forgetMe()).toBe(false)
  writeFile.mockRejectedValue(new Error('disk'))
  expect(await forgetMe()).toBe(false)
  writeFile.mockImplementation(async ({ content }) => void written.push(content))
})

it('takes the points marked by hand along, and says so when they stay on the disk', async () => {
  const keepMarked = vi.fn(async (_owner: string, _taken: unknown) => {})
  Object.assign(window.api, { poe2Build: { keepMarked } })
  const marked = { level: null, taken: [1, 2], past: [] }
  useLive.setState({ byHand: { 'one-build': marked } })
  expect(await forgetMe()).toBe(true)
  expect(useLive.getState().byHand).toEqual({})
  expect(keepMarked).toHaveBeenCalledExactlyOnceWith('one-build', null)
  vi.spyOn(console, 'error').mockImplementation(() => {})
  keepMarked.mockRejectedValueOnce(new Error('disk'))
  useLive.setState({ byHand: { 'one-build': marked } })
  expect(await forgetMe()).toBe(false)
})

it('does not say it is done while the answers to the Atlas are still on the disk', async () => {
  changeAtlas('main', { passed: [103] })
  pointsFile.isFull = true
  expect(await forgetMe()).toBe(false)
  expect(pointsFile.text).toContain('"passed":[103]')
  // The rest does not wait for it.
  expect(usePoe2Preferences.getState()).toMatchObject({ nickname: '', forgets: 1 })
  pointsFile.isFull = false
  expect(await forgetMe()).toBe(true)
  expect(pointsFile.text).not.toContain('"passed":[103]')
})

it('leaves nothing about the person in a copy that still waits, even when the rest fails', async () => {
  const OLD = 'words about me'
  disk.copy = { id: 'waiting', entries: [['poe2.preferences.v1', OLD]] }
  for (let saves = 0; saves < 3; saves += 1) {
    writeFile.mockRejectedValueOnce(new Error('disk'))
  }
  expect(await forgetMe()).toBe(false)
  expect(eraseCopies).not.toHaveBeenCalled()
  expect(disk.copy).toMatchObject({ id: 'waiting' })
  expect(JSON.stringify(disk.copy)).not.toContain(OLD)
  disk.copy = null
})

it('puts back the rest of the storage main empties, and nothing about the person', async () => {
  updatePreferences({ aboutMe: 'other words about me' })
  localStorage.setItem('panel', '320')
  localStorage.setItem('list', 'closed')
  eraseCopies.mockImplementation(async () => {
    localStorage.clear()
    localStorage.setItem('list', 'opened meanwhile')
    return true
  })
  await forgetMe()
  expect({ ...localStorage }).toMatchObject({ panel: '320', list: 'opened meanwhile' })
  const kept = Object.values({ ...localStorage }).join()
  expect(kept).toContain('"forgets":1')
  expect(kept).not.toMatch(/Someone|Brasa|words about me|nickname/)
})

it('is not undone by the settings going back to the start', async () => {
  await forgetMe()
  resetPreferences()
  expect(usePoe2Preferences.getState().forgets).toBe(1)
})

it('copies no words of the person that the window still had from before', async () => {
  localStorage.setItem('poe2.preferences.v1', '{"aboutMe":"words about me"}')
  localStorage.setItem('panel', '320')
  await forgetMe()
  const kept = JSON.stringify(disk.lastKept)
  expect(kept).toContain('320')
  expect(kept).not.toContain('words about me')
})

it('is halfway until nothing is left', async () => {
  const isUnfinished = (): boolean => isForgetUnfinished(usePoe2Preferences.getState())
  expect(isUnfinished()).toBe(false)
  eraseCopies.mockResolvedValue(false)
  await forgetMe()
  expect(isUnfinished()).toBe(true)
  eraseCopies.mockResolvedValue(true)
  changeAtlas('main', { passed: [103] })
  pointsFile.isFull = true
  await forgetMe()
  expect(isUnfinished()).toBe(true)
  pointsFile.isFull = false
  await forgetMe()
  expect(isUnfinished()).toBe(false)
})

it('erases the answers of the Atlas and its summary, and keeps the points and the route', async () => {
  const disk = new Map<string, string>()
  writeFile.mockImplementation(
    async (file: { content: string; filePath?: string }) =>
      void disk.set(file.filePath ?? '', file.content)
  )
  const summary = (): string | undefined => disk.get('C:/data/atlas-summary.json')
  const build = {
    character: { className: 'Tester', ascendancy: 'None', level: 90 },
    source: { kind: 'code', importedAt: 'invented' }
  }
  usePoe2Preferences.setState({ character: 'build', build: 'x' })
  useBuild.setState({ build: build as Poe2Build })
  useAtlasData.setState({ atlas: madeUpAtlas() })
  useCampaign.setState({ answer: 'done' })
  const why = [{ rule: 'goal' as const, value: 'currency' as const }]
  const plan = {
    tree: 'main',
    name: { text: 'A', safe: true as const },
    origin: 'build' as const,
    parts: [{ why, steps: [{ point: 103 }] }]
  }
  answerAtlas({ profile: { ...NO_PROFILE, clear: 'fast' }, goals: ['currency'] })
  changeAtlas('main', { placed: [101, 102], plan })
  changeAtlas('main', { passed: [103] })
  changeAtlas('main', { plan: null })
  changeAtlas('main', { plan })
  const stop = keepAiToldOfAtlas()
  await savePreferences()
  expect(summary()).toContain('"pointsPlaced"')

  expect(await forgetMe()).toBe(true)
  await savePreferences()
  expect(summary()).toBe('')
  expect(pointsFile.text).toContain('"placed":[101,102]')
  expect(pointsFile.text).not.toMatch(/currency|fast|gear|"passed":\[1/)
  expect(currentAtlas().answers).toEqual({ profile: NO_PROFILE, goals: [] })
  expect(treeProgress('main')).toMatchObject({
    placed: [101, 102],
    plan: { parts: [{ steps: [{ point: 103 }] }] }
  })

  useShellPlace.setState({ tab: 'atlas', view: 'tabs' })
  await vi.waitFor(() => expect(summary()).toContain('"pointsPlaced"'))
  stop()
  useBuild.setState({ build: null })
})

it('erases what was written in the conversations and never sent, and says when it stayed', async () => {
  clearNativeChatComposerDraftsForTests()
  const storage = createMemoryNativeChatComposerDraftStorage()
  setNativeChatComposerDraftStorageForTests(storage)
  const write = (scope: string): void =>
    updateNativeChatComposerDraft(scope, { text: 'words about me' }, 'immediate')
  for (const scope of ['poe2-new-chat', 'poe2-new-chat:of other', 'structured-agent-session:x']) {
    write(scope)
  }
  setPrints('poe2-new-chat', [{ id: 'print', label: 'mine' } as never])
  expect(JSON.stringify([...storage.drafts])).toContain('words about me')
  expect(hasDrafts()).toBe(true)

  expect(await forgetMe()).toBe(true)
  expect(hasDrafts()).toBe(false)
  expect(readNativeChatComposerDraft('poe2-new-chat:of other').text).toBe('')
  expect(readPrints('poe2-new-chat')).toEqual([])
  expect(JSON.stringify([...storage.drafts])).not.toContain('words about me')

  write('poe2-new-chat')
  vi.spyOn(storage, 'remove').mockRejectedValue(new Error('disk'))
  expect(await forgetMe()).toBe(false)
  clearNativeChatComposerDraftsForTests()
})
