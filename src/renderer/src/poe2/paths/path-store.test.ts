import type { StoreApi } from 'zustand'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Poe2Build } from '../../../../shared/poe2/build'
import type { PathUsed } from '../../../../shared/poe2/paths'
import { summariseBuild } from '../../../../shared/poe2/build/build-summary'
import { savedSelection } from '../../../../shared/poe2/build/build-view'
import { useBuild } from '../build/current-build'
import { keptBuild } from '../build/kept-build.test-support'
import { useKeptBuilds } from '../build/kept-builds'
import { currentPlace, makeMain } from '../chat/chat-place'
import { PRETEND_BUILD } from '../playing/pretend-build.fixture-data'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { ICE, pretendPaths } from './made-up-paths.fixture-data'
import { followPath, usePaths } from './path-store'

/** The same build going on, as another ascendancy and with other points. */
const PATH: Poe2Build = {
  ...PRETEND_BUILD,
  character: { ...PRETEND_BUILD.character, ascendancy: 'Infernalist' }
}
const FIRST = { ...savedSelection(PRETEND_BUILD), itemSetId: '1', skillSetId: '1', treeIndex: 1 }

function start(answer: PathUsed): void {
  vi.stubGlobal('window', {
    api: {
      poe2Path: {
        ...pretendPaths({ language: 'pt', build: PATH, kept: [ICE] }),
        use: async () => answer
      },
      poe2Build: { keepStage: async () => {}, keepMarked: async () => {} },
      app: { getFloatingTerminalCwd: async () => '/pretend' },
      fs: { readFile: () => Promise.reject(new Error('ENOENT')), writeFile: async () => {} }
    }
  })
}

// The files of a worker share these stores.
const clean = [usePoe2Preferences, useBuild, useKeptBuilds, usePaths].map((store) => {
  const { getInitialState, setState } = store as StoreApi<object>
  return () => setState(getInitialState(), true)
})
afterEach(() => {
  vi.unstubAllGlobals()
  clean.forEach((reset) => reset())
})

beforeEach(() => {
  usePoe2Preferences.setState({ character: 'build', build: summariseBuild(PRETEND_BUILD)!.key })
  useBuild.setState({
    build: PRETEND_BUILD,
    told: summariseBuild(PRETEND_BUILD),
    selection: FIRST,
    loaded: true,
    reading: false,
    error: null
  })
  useKeptBuilds.setState({ kept: [keptBuild('lich', { current: true })] })
})

it('goes by another path with the conversation and the stage of the build', async () => {
  start({ ok: true, build: PATH })
  makeMain('claude', 'our-talk')
  const { id } = currentPlace()

  expect(await followPath('lich', ICE)).toBeNull()

  const { build, selection } = useBuild.getState()
  expect(build?.character.ascendancy).toBe('Infernalist')
  expect(selection).toMatchObject({ itemSetId: '1', skillSetId: '1', treeIndex: 1 })
  expect(currentPlace().id).toBe(id)
  expect(usePoe2Preferences.getState().chatBuilds.builds[currentPlace().id]?.main.claude).toBe(
    'our-talk'
  )
})

it('stays where it was when the path does not open', async () => {
  start({ ok: false, error: 'not-found' } as unknown as PathUsed)
  expect(await followPath('lich', ICE)).toBe('pathNotUsed')
  expect(useBuild.getState().build).toBe(PRETEND_BUILD)
})

it('says there is no room for another path, and stays where it was', async () => {
  start({ ok: false, full: true })
  expect(await followPath('lich', ICE)).toBe('pathTooMany')
  expect(useBuild.getState()).toMatchObject({ build: PRETEND_BUILD, error: null })
})
