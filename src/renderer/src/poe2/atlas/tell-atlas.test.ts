import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { madeUpAtlas } from '../../../../shared/poe2/atlas/made-up-atlas.test-fixture'
import {
  savePreferences,
  updatePreferences,
  usePoe2Preferences
} from '../preferences/preferences-store'
import type { Poe2Build } from '../../../../shared/poe2/build'
import { useBuild } from '../build/current-build'
import { useShellPlace } from '../shell/shell-place'
import { useAtlasData } from './atlas-data'
import { savedAnswers } from './atlas-saved'
import { useAtlasStore } from './atlas-store'
import { changeAtlas } from './atlas-progress'
import { answerCampaign, useCampaign } from './campaign'
import { pretendPointsFile } from './pretend-points-file.test-support'
import { keepAiToldOfAtlas } from './tell-atlas'

const disk = new Map<string, string>()
const summary = (): string => disk.get('atlas-summary.json') ?? ''
const choices = (): { atlas: string; atlasOpen: boolean } =>
  JSON.parse(disk.get('app-preferences.json') ?? '{}')
let stop: () => void

beforeEach(async () => {
  disk.clear()
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined })
  vi.stubGlobal('window', {
    api: {
      app: { getFloatingTerminalCwd: async () => '/made-up' },
      fs: {
        readFile: async () => {
          throw new Error('ENOENT')
        },
        writeFile: async ({ filePath, content }: { filePath: string; content: string }) => {
          disk.set(filePath.replace('/made-up/', ''), content)
        }
      }
    }
  })
  usePoe2Preferences.setState({ character: 'build', build: 'x', spoilers: false })
  pretendPointsFile()
  useAtlasData.setState({ atlas: madeUpAtlas() })
  useCampaign.setState({ answer: 'done' })
  useShellPlace.setState({ tab: 'playing', view: 'tabs' })
  stop = keepAiToldOfAtlas()
  await savePreferences()
})
afterEach(() => {
  stop()
  vi.unstubAllGlobals()
})

it('leaves no hidden name on the disk after spoilers are off, with the campaign undone', async () => {
  updatePreferences({ spoilers: true })
  await savePreferences()
  expect(summary()).toContain('Secret')
  answerCampaign('not-yet')
  updatePreferences({ spoilers: false })
  await savePreferences()
  expect(summary()).toBe('')
  expect(choices()).toMatchObject({ atlas: '', atlasOpen: false })
})

it('rewrites the summary without the names when spoilers are turned off', async () => {
  updatePreferences({ spoilers: true })
  updatePreferences({ spoilers: false })
  await savePreferences()
  expect(summary()).not.toContain('Secret')
  expect(summary()).toContain('path-of-newbie-atlas')
})

it('tells of no Atlas until it is known what the person marked in it', async () => {
  useAtlasData.setState({ pointsRead: false })
  await savePreferences()
  expect(summary()).toBe('')
  useAtlasData.setState({ pointsRead: true })
  await vi.waitFor(() => expect(summary()).toContain('path-of-newbie-atlas'))
})

it('empties what an earlier run left, even before the Atlas is read', async () => {
  updatePreferences({ spoilers: true })
  await savePreferences()
  useAtlasData.setState({ atlas: null })
  await savePreferences()
  expect(summary()).toBe('')
})

it('keeps the points placed during a conversation and whether the tab is open', async () => {
  useShellPlace.setState({ tab: 'atlas' })
  changeAtlas('main', { placed: [101, 102] })
  await vi.waitFor(() => expect(summary()).toContain('"pointsPlaced":2'))
  await savePreferences()
  expect(choices().atlasOpen).toBe(true)
  updatePreferences({ panelHidden: true })
  await savePreferences()
  expect(choices().atlasOpen).toBe(false)
  updatePreferences({ panelHidden: false })
})

it('tells of no points while the person did not say whose they are', async () => {
  const trees = {
    main: { placed: [101], options: {}, passed: [], plan: null, past: [] }
  }
  useAtlasStore.setState({
    atlases: { a: { label: 'A', trees, answers: savedAnswers(null) } },
    of: { '["tester","",""]': 'a' }
  })
  const build = {
    character: { className: 'Tester', ascendancy: 'None', level: 90 },
    source: { kind: 'code', importedAt: 'invented' }
  }
  useBuild.setState({ build: build as Poe2Build })
  await savePreferences()
  expect(summary()).toBe('')
  useBuild.setState({ build: null })
})
