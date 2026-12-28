import { beforeEach, describe, expect, it } from 'vitest'
import type { Poe2Build } from '../../../../shared/poe2/build'
import { useBuild } from '../build/current-build'
import { answerAtlas } from './atlas-answers'
import { useAtlasData } from './atlas-data'
import { changeAtlas, treeProgress, undoAtlas } from './atlas-progress'
import { atlasOwner } from './atlas-owner'
import { NO_PROFILE } from './atlas-saved'
import {
  chooseAtlas,
  currentAtlas,
  currentAtlasId,
  holdAtlas,
  settleAtlas,
  useAtlasStore
} from './atlas-store'
import { OLD_ID } from './atlas-whose'
import { openPointsAgain, pointsFile, pretendPointsFile } from './pretend-points-file.test-support'

const plan = {
  tree: 'main',
  name: { text: 'A', safe: true as const },
  origin: 'build' as const,
  parts: [{ steps: [{ point: 103 }] }]
}

const store = () => useAtlasStore.getState()
const owner = () => atlasOwner(useBuild.getState().build!)
const guessed = (): boolean => Object.hasOwn(store().guessed, owner().exact[0]!)
const count = (): number => Object.keys(store().atlases).length
let imports = 0

/** Invented characters: only what tells them apart is there. */
function open(
  fileName: string | null,
  level = 70,
  ascendancy = 'Test Path',
  importedAt = `import ${(imports += 1)}`,
  notes = ''
): void {
  const build: Poe2Build = {
    schemaVersion: 1,
    character: {
      className: 'Tester',
      ascendancy,
      level,
      mainSocketGroup: 1,
      targetVersion: '0_1'
    },
    source: fileName
      ? { kind: 'file', importedAt, fileName }
      : { kind: 'link', importedAt, site: 'pobb.in', url: `https://pobb.in/${level}` },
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
    notes: { trust: 'untrusted-third-party', text: notes }
  }
  useBuild.setState({ build })
  settleAtlas()
}

function reopen(): void {
  openPointsAgain()
}

beforeEach(() => {
  pretendPointsFile()
  useBuild.setState({ build: null })
  useAtlasData.setState({ atlas: null })
})

describe('the Atlas of each build', () => {
  it('keeps points, route, answers and undo while another build has its own', () => {
    open('A.xml')
    changeAtlas('main', { placed: [101, 102] })
    changeAtlas('main', { plan })
    answerAtlas({ profile: { ...NO_PROFILE, clear: 'fast' }, goals: ['currency'] })

    open('B.xml')
    expect(treeProgress('main')).toMatchObject({ placed: [], plan: null })
    expect(currentAtlas().answers.goals).toEqual([])
    answerAtlas({ profile: { ...NO_PROFILE, clear: 'slow' }, goals: ['safety'] })
    changeAtlas('main', { placed: [201] })
    reopen()

    open('A.xml')
    expect(treeProgress('main')).toMatchObject({ placed: [101, 102], plan })
    expect(currentAtlas().answers).toMatchObject({
      profile: { clear: 'fast' },
      goals: ['currency']
    })
    undoAtlas('main')
    expect(treeProgress('main')).toMatchObject({ placed: [101, 102], plan: null })
  })

  it('is the same without asking for the same file, link or saved build', () => {
    open('A.xml', 70, 'Test Path', 'monday')
    changeAtlas('main', { placed: [101] })
    // The browser named the second download.
    open('A (1).xml', 70)
    expect(treeProgress('main').placed).toEqual([101])
    reopen()
    open('A.xml', 70, 'Test Path', 'monday')
    expect(treeProgress('main').placed).toEqual([101])
    open(null, 60)
    changeAtlas('main', { placed: [301] })
    open(null, 60)
    expect(treeProgress('main').placed).toEqual([301])
  })

  it('is the same after a swap accepted or undone, and another import has its own', () => {
    // A build by link has no name: without its own import it would be asked about.
    open(null, 70, 'Test Path', 'monday')
    changeAtlas('main', { placed: [101, 102] })
    open(null, 70, 'Test Path', 'monday', 'swapped')
    expect(treeProgress('main').placed).toEqual([101, 102])
    expect(guessed()).toBe(false)
    open('B.xml', 80, 'Other Path')
    expect(treeProgress('main').placed).toEqual([])
    open(null, 70, 'Test Path', 'monday', 'swapped')
    expect(treeProgress('main').placed).toEqual([101, 102])
    open(null, 70, 'Test Path', 'monday')
    expect(treeProgress('main').placed).toEqual([101, 102])
  })

  it('goes on without asking with a file alike whose level did not go down', () => {
    open('A.xml', 70)
    changeAtlas('main', { placed: [101] })
    const first = currentAtlasId()
    open('A.xml', 85)
    expect(currentAtlasId()).toBe(first)
    expect(guessed()).toBe(true)
    changeAtlas('main', { placed: [101, 102] })
    reopen()
    open('A (2).xml', 85.5)
    expect(treeProgress('main').placed).toEqual([101, 102])
    // Lower: it can be another character with the same file name.
    open('A.xml', 84)
    expect(currentAtlasId()).not.toBe(first)
    chooseAtlas(first)
    expect(guessed()).toBe(false)
    open('A.xml', 84.5)
    expect(currentAtlasId()).toBe(first)
  })

  it('takes a new one, and changes none, when more than one alike was used', () => {
    open('A.xml', 70)
    changeAtlas('main', { placed: [101] })
    const first = currentAtlasId()
    open('A.xml', 60)
    changeAtlas('main', { placed: [201] })
    const second = currentAtlasId()
    reopen()
    for (const level of [50, 65, 87]) {
      open('A.xml', level)
      expect([first, second]).not.toContain(currentAtlasId())
    }
    expect(count()).toBe(3)
    chooseAtlas(second)
    expect(treeProgress('main').placed).toEqual([201])
    expect(store().atlases[first]?.level).toBe(70)
  })

  it('does not pile up empty ones', () => {
    open('A.xml', 70)
    changeAtlas('main', { placed: [101] })
    for (let level = 71; level < 76; level += 1) {
      open('A.xml', level)
      open(`Other ${level}.xml`, level)
      open(null, level)
    }
    // The used one, and the one on the screen.
    expect(count()).toBe(2)
    const { atlases, of, guessed: before } = store()
    expect(Object.values(of).every((id) => Object.hasOwn(atlases, id))).toBe(true)
    expect(Object.keys(before).every((name) => Object.hasOwn(of, name))).toBe(true)
    open('A.xml', 80)
    expect(treeProgress('main').placed).toEqual([101])
  })

  it('keeps the level and the day of the last change, to tell one from another', () => {
    open('A.xml', 70)
    changeAtlas('main', { placed: [101] })
    reopen()
    const { level, at } = currentAtlas()
    expect(level).toBe(70)
    expect(Date.parse(at ?? '')).toBeGreaterThan(Date.now() - 60_000)
  })

  it('changes nothing of the Atlas a changed import may have had, and goes on with it when chosen', () => {
    open('A.xml', 70, 'None')
    changeAtlas('main', { placed: [101] })
    const first = currentAtlasId()
    const before = store().atlases[first]
    // It got its ascendancy.
    open('A.xml', 85)
    changeAtlas('main', { placed: [201] })
    expect(store().atlases[first]).toEqual(before)
    chooseAtlas(first)
    expect(treeProgress('main').placed).toEqual([101])
    expect(currentAtlas().label).toBe('Tester · Test Path · A (2)')
    reopen()
    open('A.xml', 85)
    expect(treeProgress('main').placed).toEqual([101])
  })

  it('never mixes two builds alike that came by link', () => {
    open(null, 60)
    changeAtlas('main', { placed: [101] })
    const first = currentAtlasId()
    open(null, 90)
    changeAtlas('main', { placed: [201] })
    reopen()
    // Importing the first again used to open the points of the second.
    open(null, 60)
    expect(currentAtlasId()).toBe(first)
    expect(treeProgress('main').placed).toEqual([101])
    open(null, 90)
    expect(treeProgress('main').placed).toEqual([201])
    open(null, 95)
    expect(treeProgress('main').placed).toEqual([])
  })

  it('leaves what an older version kept only by class and name for the person to choose', () => {
    const trees = { main: { placed: [101], options: {}, passed: [], plan: null, past: [] } }
    const key = '["tester","test path",""]'
    pointsFile.text = JSON.stringify({
      atlases: { [key]: { label: 'Tester', trees } },
      of: { [key]: key }
    })
    reopen()
    open(null, 60)
    expect(treeProgress('main').placed).toEqual([])
    chooseAtlas(key)
    expect(treeProgress('main').placed).toEqual([101])
  })

  it('gives what had no owner, once, to the first build', () => {
    const trees = { main: { placed: [101], options: {}, passed: [], plan, past: [] } }
    const answers = { profile: { clear: 'fast' }, goals: ['gear'] }
    pointsFile.text = JSON.stringify({ atlases: { [OLD_ID]: { label: '', trees, answers } } })
    reopen()
    // Nobody's while the saved build is still being read.
    expect(treeProgress('main').placed).toEqual([])
    open('A.xml')
    expect(treeProgress('main')).toMatchObject({ placed: [101], plan })
    expect(currentAtlas().answers.goals).toEqual(['gear'])
    open('B.xml')
    expect(treeProgress('main').placed).toEqual([])
    reopen()
    open('A.xml')
    expect(treeProgress('main').placed).toEqual([101])
  })

  it('lets the person correct whose it is without losing any', () => {
    open(null, 60)
    changeAtlas('main', { placed: [101] })
    const first = currentAtlasId()
    open(null, 70)
    changeAtlas('main', { placed: [201] })
    chooseAtlas(first)
    reopen()
    expect(treeProgress('main').placed).toEqual([101])
    expect(Object.values(useAtlasStore.getState().atlases)).toHaveLength(2)
  })
})

describe('the followed file is saved again', () => {
  it.each([
    ['at a higher level', 80, 'Test Path'],
    ['at a lower level', 40, 'Test Path'],
    ['with another ascendancy', 80, 'Other Path']
  ])('goes on with its Atlas %s, without asking', async (_name, level, ascendancy) => {
    open('Mine.xml', 70, 'Test Path', 'same import')
    changeAtlas('main', { plan })
    const id = currentAtlasId()
    const keep = holdAtlas()
    open('Mine.xml', level, ascendancy, 'same import')
    keep()
    expect(currentAtlasId()).toBe(id)
    expect(guessed()).toBe(false)
    expect(count()).toBe(1)
    expect(currentAtlas().trees.main?.plan).toEqual(plan)
  })
})
