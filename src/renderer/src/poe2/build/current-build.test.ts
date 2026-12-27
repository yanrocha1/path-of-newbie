import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Poe2Build } from '../../../../shared/poe2/build'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { summariseBuild } from '../../../../shared/poe2/build/build-summary'
import {
  changingBuild,
  goingOnWith,
  linkIn,
  loadBuild,
  useBuild,
  watchBuildChanges
} from './current-build'

afterEach(() => {
  vi.unstubAllGlobals()
  useBuild.setState({
    build: null,
    told: null,
    selection: null,
    loaded: false,
    reading: false,
    error: null
  })
  usePoe2Preferences.setState({ character: 'none', build: '' })
})

describe('linkIn', () => {
  it.each([
    ['https://pobb.in/AbCd1234', 'https://pobb.in/AbCd1234'],
    [' pobb.in/AbCd1234 ', 'https://pobb.in/AbCd1234'],
    ['http://poe.ninja/poe2/pob/abc', 'https://poe.ninja/poe2/pob/abc'],
    ['https://pobb.in:8443/AbCd1234', 'https://pobb.in:8443/AbCd1234'],
    ['pobb.in:8443/AbCd1234', 'https://pobb.in:8443/AbCd1234'],
    ['https://me@pobb.in/AbCd1234', 'https://me@pobb.in/AbCd1234'],
    ['eNrtXVtz2ziyfs6vQOnhVO3Z-_abc/def==', null],
    ['<PathOfBuilding2><Notes>https://pobb.in/a</Notes></PathOfBuilding2>', null],
    ['', null]
  ])('reads %s', (pasted, link) => {
    expect(linkIn(pasted)).toBe(link)
  })
})

function stubWindowApi(options: { getCurrent?: () => Promise<Poe2Build | null> }) {
  let listener: ((build: Poe2Build | null) => void) | null = null
  const writes: { filePath: string; content: string }[] = []
  vi.stubGlobal('window', {
    api: {
      poe2Build: {
        getCurrent: options.getCurrent ?? (async () => null),
        onChanged: (cb: (build: Poe2Build | null) => void) => {
          listener = cb
          return () => {
            if (listener === cb) {
              listener = null
            }
          }
        }
      },
      app: {
        getFloatingTerminalCwd: async () => '/fake/floating-workspace'
      },
      fs: {
        readFile: async () => {
          throw new Error('ENOENT')
        },
        writeFile: async (entry: { filePath: string; content: string }) => {
          writes.push(entry)
        }
      }
    }
  })
  return {
    emit: (build: Poe2Build | null) => listener?.(build),
    writes
  }
}

describe('missing build reset', () => {
  it('resets character preference to none when the main process reports no build on load', async () => {
    const { writes } = stubWindowApi({ getCurrent: async () => null })
    usePoe2Preferences.setState({ character: 'build', build: 'stale-build-key' })

    await loadBuild()
    await Promise.resolve()

    expect(useBuild.getState()).toMatchObject({ build: null, told: null, loaded: true })
    expect(usePoe2Preferences.getState()).toMatchObject({ character: 'none', build: '' })
    expect(writes.some((entry) => entry.filePath.endsWith('build-summary.json'))).toBe(false)
  })

  it('resets character preference to none when the main process broadcasts a missing build', () => {
    const { emit } = stubWindowApi({})
    usePoe2Preferences.setState({ character: 'build', build: 'stale-build-key' })

    const stop = watchBuildChanges()
    emit(null)

    expect(useBuild.getState()).toMatchObject({ build: null, told: null, loaded: true })
    expect(usePoe2Preferences.getState()).toMatchObject({ character: 'none', build: '' })

    usePoe2Preferences.setState({ character: 'example', build: '' })
    emit(null)
    expect(usePoe2Preferences.getState().character).toBe('example')

    stop()
    usePoe2Preferences.setState({ character: 'build', build: 'other' })
    emit(null)
    expect(usePoe2Preferences.getState().character).toBe('build')
  })
})

const build = (level: number): Poe2Build => ({
  schemaVersion: 1,
  source: { kind: 'code', importedAt: '' },
  character: {
    className: 'Witch',
    ascendancy: '',
    level,
    mainSocketGroup: 1,
    targetVersion: '0_1'
  },
  sets: {
    items: [],
    activeItemSetId: '1',
    skills: [],
    activeSkillSetId: '1',
    trees: [],
    activeTreeIndex: 1,
    configs: [],
    activeConfigSetId: '1'
  },
  savedFileStats: { kind: 'saved-in-file', calculatedNow: false, stats: {} },
  notes: { trust: 'untrusted-third-party', text: '' }
})

describe('changingBuild', () => {
  it('shows the build a swap left, and tells the AI of it', async () => {
    let saved = build(10)
    stubWindowApi({ getCurrent: async () => saved })
    usePoe2Preferences.setState({ character: 'build', build: '' })
    await loadBuild()
    await expect(
      changingBuild(async () => {
        saved = build(11)
        throw new Error('the window did not hear the answer')
      })
    ).rejects.toThrow()
    expect(useBuild.getState().build?.character.level).toBe(11)
    expect(usePoe2Preferences.getState().build).toBe(summariseBuild(saved).key)
  })
})

describe('goingOnWith', () => {
  const staged = (level: number, stages = 2): Poe2Build => {
    const one = build(level)
    const ids = Array.from({ length: stages }, (_, at) => String(at + 1))
    const empty = { slots: {}, jewelSockets: {}, runes: {} }
    const items = ids.map((id) => ({ id, title: id, weaponSet: 1, ...empty }))
    const skills = ids.map((id) => ({ id, title: id, groups: [] }))
    return { ...one, sets: { ...one.sets, items, skills } }
  }
  let saved: Poe2Build
  let emit: (build: Poe2Build | null) => void
  beforeEach(async () => {
    saved = staged(10)
    emit = stubWindowApi({ getCurrent: async () => saved }).emit
    usePoe2Preferences.setState({ character: 'build', build: '' })
    await loadBuild()
  })
  const save = (next: Poe2Build): Promise<boolean> =>
    goingOnWith(async () => {
      saved = next
      emit(next)
      return true
    })

  it('shows the build saved again and names it for the AI to be told', async () => {
    const stop = watchBuildChanges()
    await save(staged(11))
    stop()
    expect(usePoe2Preferences.getState().build).toBe(summariseBuild(saved).key)
    expect(useBuild.getState().build?.character.level).toBe(11)
  })

  it('stays at the stage being looked at only while the file has it', async () => {
    const seen = { itemSetId: '2', skillSetId: '2', weaponSet: 1, treeIndex: 0 } as const
    useBuild.setState({ selection: seen })
    await save(staged(11))
    expect(useBuild.getState().selection).toEqual(seen)
    await save(staged(12, 1))
    expect(useBuild.getState().selection).toMatchObject({ itemSetId: '1', skillSetId: '1' })
  })

  it('finds the tree being looked at when one before it is taken out', async () => {
    const withTrees = (level: number, titles: readonly string[]): Poe2Build => {
      const one = staged(level)
      const trees = titles.map((title, at) => ({
        index: at + 1,
        title,
        treeVersion: '0_4' as const,
        classId: 1,
        ascendClassId: 0,
        nodes: [],
        weaponSet1Nodes: [],
        weaponSet2Nodes: [],
        attributeOverrides: { str: [], dex: [], int: [] },
        sockets: {}
      }))
      return { ...one, sets: { ...one.sets, trees, activeTreeIndex: titles.length } }
    }
    saved = withTrees(10, ['early', 'middle', 'late'])
    await loadBuild()
    useBuild.setState({ selection: { ...useBuild.getState().selection!, treeIndex: 2 } })
    await save(withTrees(11, ['middle', 'late']))
    expect(useBuild.getState().selection?.treeIndex).toBe(1)
    await save(withTrees(12, ['new', 'late']))
    expect(useBuild.getState().selection?.treeIndex).toBe(2)
  })

  it.each([true, false])(
    'shows the last build when a swap is accepted at that moment (swap first: %s)',
    async (isSwapFirst) => {
      let end = (): void => undefined
      const slow = new Promise<void>((done) => (end = done))
      const swap = changingBuild(async () => {
        if (!isSwapFirst) {
          return { reason: 'stale' }
        }
        saved = staged(11)
        await slow
        return { build: summariseBuild(saved).key }
      })
      const file = goingOnWith(async () => {
        if (isSwapFirst) {
          return false
        }
        saved = staged(12)
        await slow
        return true
      })
      // Whoever lost is told so before the other ends.
      await (isSwapFirst ? file : swap)
      end()
      await Promise.all([swap, file])
      const now = usePoe2Preferences.getState()
      expect(now.build).toBe(summariseBuild(saved).key)
      expect(useBuild.getState().told?.key).toBe(now.build)
    }
  )

  it('goes with the file when it opens in another stage', async () => {
    const next = staged(11)
    await save({ ...next, sets: { ...next.sets, activeItemSetId: '2', activeSkillSetId: '2' } })
    expect(useBuild.getState().selection).toMatchObject({ itemSetId: '2', skillSetId: '2' })
  })
})
