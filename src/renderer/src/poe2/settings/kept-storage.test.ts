// @vitest-environment happy-dom
import { beforeEach, expect, it, vi } from 'vitest'
import type * as KeptStorage from './kept-storage'
import type { StorageCopy } from './storage-copy'

const disk = vi.hoisted(() => ({ copy: null as StorageCopy | null, isBroken: false }))
vi.mock('./storage-copy', () => ({
  keepStorageCopy: async (copy: StorageCopy) => {
    disk.copy = copy
  },
  readStorageCopy: async () => {
    if (disk.isBroken) {
      throw new Error('disk')
    }
    return disk.copy
  },
  dropStorageCopy: async () => {
    disk.copy = null
  }
}))

const MINE = { 'poe2.atlas.v3': 'points', 'poe2.campaign.v1': 'done', panel: '320' }
const reload = vi.fn()

/** The window as it loads: it looks once each time. */
async function load(): Promise<typeof KeptStorage> {
  vi.resetModules()
  return import('./kept-storage')
}
/** The app as it opens: only what reached the disk is there, and nothing of the last opening. */
async function open(onDisk: object = { ...localStorage }): Promise<typeof KeptStorage> {
  sessionStorage.clear()
  fill(onDisk)
  return load()
}
/** The app opens, puts things back and loads its window again. */
async function openAndPutBack(onDisk: object): Promise<typeof KeptStorage> {
  const opened = await open(onDisk)
  expect(await opened.bringStorageBack()).toBe(true)
  const again = await load()
  expect(await again.bringStorageBack()).toBe(false)
  return again
}
const fill = (entries: object): void => {
  localStorage.clear()
  for (const [key, value] of Object.entries(entries)) {
    localStorage.setItem(key, value)
  }
}
/** Main answers first, and this window sees it only later. */
const emptiedLate = async (): Promise<boolean> => {
  setTimeout(() => localStorage.clear(), 60)
  return true
}

beforeEach(() => {
  disk.copy = null
  disk.isBroken = false
  sessionStorage.clear()
  reload.mockReset()
  vi.stubGlobal('location', { reload })
  fill(MINE)
})

it('puts everything back after the window sees that it was emptied', async () => {
  const { withStorageKept } = await open()
  expect(await withStorageKept(emptiedLate)).toBe(true)
  await new Promise((resolve) => setTimeout(resolve, 100))
  expect({ ...localStorage }).toMatchObject(MINE)
})

it('keeps what was written meanwhile', async () => {
  const { withStorageKept } = await open()
  await withStorageKept(async () => {
    localStorage.clear()
    localStorage.setItem('panel', '400')
    return true
  })
  expect({ ...localStorage }).toMatchObject({ ...MINE, panel: '400' })
})

it('empties nothing without its copy on the disk, and waits for nothing when main failed', async () => {
  const { withStorageKept } = await open()
  const empty = vi.fn(async () => {
    expect(Object.fromEntries(disk.copy?.entries ?? [])).toEqual(MINE)
    return false
  })
  const started = Date.now()
  expect(await withStorageKept(empty)).toBe(false)
  expect(Date.now() - started).toBeLessThan(500)
  expect({ ...localStorage }).toMatchObject(MINE)
})

it.each([
  ['before anything was put back', {}],
  ['and the new start wrote its own', { panel: '100' }]
])('brings it back when the app closed in the middle, %s', async (_name, left) => {
  const { withStorageKept } = await open()
  await withStorageKept(emptiedLate)
  // What was put back never reached the disk, once and again.
  for (let times = 1; times <= 3; times += 1) {
    await openAndPutBack(left)
    expect(reload).toHaveBeenCalledTimes(times)
    expect({ ...localStorage }).toMatchObject(MINE)
    expect(disk.copy).not.toBeNull()
  }

  // Now it did: only this opening knows, and the copy goes.
  const last = await open()
  expect(await last.bringStorageBack()).toBe(false)
  expect(reload).toHaveBeenCalledTimes(3)
  expect(disk.copy).toBeNull()
  expect({ ...localStorage }).toEqual(MINE)
})

it('never takes an old copy over what changed since', async () => {
  const { withStorageKept } = await open()
  await withStorageKept(emptiedLate)
  await openAndPutBack({})
  localStorage.setItem('poe2.atlas.v3', 'more points')
  const next = await open()
  expect(await next.bringStorageBack()).toBe(false)
  expect(localStorage.getItem('poe2.atlas.v3')).toBe('more points')
  expect(reload).toHaveBeenCalledOnce()
})

it('copies what is there now when it empties again before the last copy went', async () => {
  const first = await open()
  await first.withStorageKept(emptiedLate)
  const { withStorageKept } = await openAndPutBack({})
  localStorage.setItem('poe2.atlas.v3', 'more points')
  const old = disk.copy
  await withStorageKept(async () => {
    expect(disk.copy?.id).not.toBe(old?.id)
    return emptiedLate()
  })
  await openAndPutBack({})
  expect({ ...localStorage }).toMatchObject({ ...MINE, 'poe2.atlas.v3': 'more points' })
})

it('does not bring the last copy back when the app closes before the next one', async () => {
  const first = await open()
  await first.withStorageKept(emptiedLate)
  const { withStorageKept } = await openAndPutBack({})
  localStorage.setItem('poe2.atlas.v3', 'more points')
  const old = disk.copy
  let onDisk = {}
  await withStorageKept(async () => {
    onDisk = { ...localStorage }
    return false
  })
  disk.copy = old
  const next = await open(onDisk)
  expect(await next.bringStorageBack()).toBe(false)
  expect(localStorage.getItem('poe2.atlas.v3')).toBe('more points')
})

it('takes what was forgotten out of a copy that still waits', async () => {
  localStorage.setItem('words', 'about me')
  const first = await open()
  await first.forgetInStorageCopy()
  expect(disk.copy).toBeNull()
  await first.withStorageKept(emptiedLate)
  const { forgetInStorageCopy } = await openAndPutBack({})
  localStorage.removeItem('words')
  await forgetInStorageCopy()
  expect(JSON.stringify(disk.copy)).not.toContain('about me')
  await openAndPutBack({})
  expect({ ...localStorage }).toMatchObject(MINE)
  expect(localStorage.getItem('words')).toBeNull()
})

it('writes over no copy it could not read', async () => {
  const { withStorageKept } = await open()
  await withStorageKept(emptiedLate)
  const next = await open({})
  disk.isBroken = true
  expect(await next.bringStorageBack()).toBe(false)
  const empty = vi.fn(async () => true)
  await expect(next.withStorageKept(empty)).rejects.toThrow('disk')
  expect(empty).not.toHaveBeenCalled()
  disk.isBroken = false
  expect(await next.withStorageKept(empty)).toBe(false)
  expect({ ...localStorage }).toMatchObject(MINE)
})
