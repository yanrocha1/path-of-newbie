// @vitest-environment happy-dom
import { beforeEach, expect, it, vi } from 'vitest'
import { madeUpAtlas } from '../../../../shared/poe2/atlas/made-up-atlas.test-fixture'
import { isAtlasPointsWhole } from '../../../../shared/poe2/atlas/atlas-points-text'
import type * as AtlasData from './atlas-data'
import type * as AtlasProgress from './atlas-progress'
import type * as AtlasStore from './atlas-store'
import type * as KeptStorage from '../settings/kept-storage'
import type * as Preferences from '../preferences/preferences-store'
import type { StorageCopy } from '../settings/storage-copy'

const copies = vi.hoisted(() => ({ copy: null as StorageCopy | null, isBroken: false }))
vi.mock('../settings/storage-copy', () => ({
  keepStorageCopy: async (copy: StorageCopy) => void (copies.copy = copy),
  readStorageCopy: async () => {
    if (copies.isBroken) {
      throw new Error('disk')
    }
    return copies.copy
  },
  dropStorageCopy: async () => void (copies.copy = null)
}))

const WINDOW_KEY = 'poe2.atlas.v3'
const CLEAN = {
  file: null as string | null,
  reads: 0,
  isHeld: false,
  refuses: false,
  changes: '',
  hasDamaged: false,
  forgotten: 0
}
const disk = { ...CLEAN }
const api = {
  poe2Atlas: {
    readPoints: async () => {
      disk.reads += 1
      if (disk.isHeld) {
        throw new Error('EBUSY')
      }
      const text = disk.file && disk.file + disk.changes
      if (text !== null && !isAtlasPointsWhole(text)) {
        disk.file = null
        disk.hasDamaged = true
      }
      return { text: disk.file && text, hasDamaged: disk.hasDamaged }
    },
    keepPoints: async (text: string, forgetting: boolean) => {
      if (disk.refuses) {
        throw new Error('full')
      }
      disk.file = text
      disk.forgotten += forgetting ? 1 : 0
    }
  }
}

type App = typeof AtlasStore &
  typeof AtlasData &
  typeof AtlasProgress &
  typeof KeptStorage &
  typeof Preferences
/** The window as it opens: nothing of the one before is left but the disk and the storage. */
async function open(): Promise<App> {
  vi.resetModules()
  return {
    ...(await import('./atlas-store')),
    ...(await import('./atlas-data')),
    ...(await import('./atlas-progress')),
    ...(await import('../settings/kept-storage')),
    ...(await import('../preferences/preferences-store'))
  }
}
const plan = {
  tree: 'main',
  name: { text: 'Secret Boss' },
  origin: 'package' as const,
  parts: [{ steps: [{ point: 103 }] }]
}
const tree = (...placed: number[]) => ({
  main: { placed, options: {}, passed: [], plan, past: [] }
})
const kept = (...placed: number[]): string =>
  JSON.stringify({ atlases: { a: { label: 'A', trees: tree(...placed) } }, of: {} })
const marked = ({ useAtlasStore }: App): unknown =>
  Object.values(useAtlasStore.getState().atlases)[0]?.trees.main?.placed

beforeEach(() => {
  vi.useRealTimers()
  localStorage.clear()
  sessionStorage.clear()
  Object.assign(copies, { copy: null, isBroken: false })
  Object.assign(disk, CLEAN)
  Object.assign(window, { api })
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
})

it('moves to the file what the window had, once, and keeps to the spoilers', async () => {
  localStorage.setItem(WINDOW_KEY, kept(101, 102))
  localStorage.setItem('poe2.atlas-answers.v1', '{"goals":["gear"]}')
  localStorage.setItem('panel', '320')
  const app = await open()
  expect(app.useAtlasData.getState().pointsRead).toBe(false)
  expect(await app.loadAtlasPoints()).toBe(true)
  expect(marked(app)).toEqual([101, 102])
  expect(disk.file).toContain('"placed":[101,102]')
  expect(disk.file).not.toContain('Secret')
  expect(Object.keys({ ...localStorage })).toEqual(['panel'])

  const again = await open()
  await again.loadAtlasPoints()
  expect(marked(again)).toEqual([101, 102])
})

it('moves what 0.1 kept for all the builds too', async () => {
  localStorage.setItem('poe2.atlas.v2', JSON.stringify(tree(101)))
  localStorage.setItem('poe2.atlas-answers.v1', '{"goals":["gear"]}')
  const app = await open()
  await app.loadAtlasPoints()
  expect(marked(app)).toEqual([101])
  expect(disk.file).toContain('"goals":["gear"]')
  expect(localStorage.length).toBe(0)
})

it('keeps the window’s copy until the file is read back as it was written', async () => {
  localStorage.setItem(WINDOW_KEY, kept(101))
  disk.refuses = true
  const refused = await open()
  await refused.loadAtlasPoints()
  // The Atlas opens all the same, and says that this PC did not keep it.
  expect(marked(refused)).toEqual([101])
  expect(refused.useAtlasStore.getState().saved).toBe(false)
  expect(localStorage.getItem(WINDOW_KEY)).toBe(kept(101))

  Object.assign(disk, { refuses: false, changes: ' ' })
  const changed = await open()
  await changed.loadAtlasPoints()
  expect(localStorage.getItem(WINDOW_KEY)).toBe(kept(101))

  Object.assign(disk, { file: null, changes: '' })
  const app = await open()
  await app.loadAtlasPoints()
  expect(localStorage.getItem(WINDOW_KEY)).toBeNull()
})

it('believes the file over an older copy the window still has, unless the file is damaged', async () => {
  disk.file = kept(101, 102, 103)
  localStorage.setItem(WINDOW_KEY, kept(101))
  const app = await open()
  await app.loadAtlasPoints()
  expect(marked(app)).toEqual([101, 102, 103])
  expect(localStorage.getItem(WINDOW_KEY)).toBeNull()

  disk.file = '{"atlases":'
  localStorage.setItem(WINDOW_KEY, kept(101))
  const damaged = await open()
  await damaged.loadAtlasPoints()
  expect(marked(damaged)).toEqual([101])
})

it('writes nothing over a file that is there and does not open, and reads it when it does', async () => {
  vi.useFakeTimers()
  disk.file = kept(101, 102)
  disk.isHeld = true
  const app = await open()
  app.useAtlasData.setState({ atlas: madeUpAtlas() })
  const loading = app.loadAtlasPoints()
  await vi.advanceTimersByTimeAsync(20_000)
  expect(disk.reads).toBeGreaterThan(3)
  expect(app.useAtlasData.getState().pointsRead).toBe(false)
  app.changeAtlas('main', { placed: [5] })
  expect(app.useAtlasStore.getState().atlases).toEqual({})
  const forgetting = app.forgetAtlasAnswers()
  await vi.advanceTimersByTimeAsync(4000)
  expect(await forgetting).toBe(false)
  expect(disk.file).toBe(kept(101, 102))

  disk.isHeld = false
  await vi.advanceTimersByTimeAsync(5000)
  expect(await loading).toBe(true)
  expect(marked(app)).toEqual([101, 102])
})

it('waits for the storage that main has emptied, and for a copy that was not put back', async () => {
  localStorage.setItem(WINDOW_KEY, kept(101))
  const app = await open()
  let emptied = (): void => {}
  const cleaning = app.withStorageKept(async () => {
    localStorage.clear()
    await new Promise<void>((resolve) => void (emptied = resolve))
    return true
  })
  await vi.waitFor(() => expect(localStorage.length).toBe(0))
  const loading = app.loadAtlasPoints()
  await new Promise((resolve) => setTimeout(resolve, 30))
  expect(app.useAtlasData.getState().pointsRead).toBe(false)
  emptied()
  await cleaning
  await loading
  expect(marked(app)).toEqual([101])

  // The app closed right after the emptying: only the copy has them.
  disk.file = null
  copies.copy = { id: 'waiting', entries: [[WINDOW_KEY, kept(101, 102)]] }
  localStorage.clear()
  sessionStorage.clear()
  const reload = vi.spyOn(location, 'reload').mockImplementation(() => undefined)
  expect(await (await open()).loadAtlasPoints()).toBe(false)
  expect(reload).toHaveBeenCalledOnce()
  expect(disk.file).toBeNull()
  const back = await open()
  await back.loadAtlasPoints()
  expect(marked(back)).toEqual([101, 102])
})

it('tries again while nobody can tell whether a copy waits, and does not wait forever', async () => {
  vi.useFakeTimers()
  copies.isBroken = true
  const app = await open()
  const loading = app.loadAtlasPoints()
  await vi.advanceTimersByTimeAsync(200)
  expect(app.useAtlasData.getState().pointsRead).toBe(false)
  await vi.advanceTimersByTimeAsync(10_000)
  expect(await loading).toBe(true)
  // With nothing to keep, no file is made.
  expect(disk.file).toBeNull()
})

it('says once that the file was damaged, until the person read it, and again for another', async () => {
  const isNews = ({ useAtlasStore }: App): boolean => {
    const { hasDamaged, lossSeen } = useAtlasStore.getState()
    return hasDamaged && lossSeen !== true
  }
  disk.file = kept(101).slice(0, 40)
  await (await open()).loadAtlasPoints()
  // The app may close before the screen shows it.
  const app = await open()
  await app.loadAtlasPoints()
  expect(isNews(app)).toBe(true)
  app.changeAtlas('main', { placed: [101] })
  expect(isNews(app)).toBe(true)
  app.noteLossSeen()
  expect(isNews(app)).toBe(false)
  await vi.waitFor(() => expect(disk.file).toContain('"lossSeen":true'))
  const again = await open()
  await again.loadAtlasPoints()
  expect(isNews(again)).toBe(false)
  expect(marked(again)).toEqual([101])

  disk.file = '{'
  const another = await open()
  await another.loadAtlasPoints()
  expect(isNews(another)).toBe(true)
})
