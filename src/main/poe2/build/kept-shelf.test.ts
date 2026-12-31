import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type * as BuildFiles from './build-files'
import { Poe2BuildStore } from './build-store'

/** Reading a build waits here, once what is on the disk was read. */
const disk = vi.hoisted(() => ({ hold: null as Promise<void> | null }))
vi.mock('./build-files', async (load) => {
  const real = await load<typeof BuildFiles>()
  return {
    ...real,
    readBuildIn: async (folder: string) => {
      const { hold } = disk
      const saved = await real.readBuildIn(folder)
      await hold
      return saved
    }
  }
})

const xmlOf = (className: string, level: number): string =>
  `<PathOfBuilding2><Build level="${level}" targetVersion="0_1" className="${className}" ascendClassName="None" mainSocketGroup="1"/><Tree activeSpec="1"><Spec title="A" treeVersion="1_0" nodes=""/></Tree><Skills activeSkillSet="1"><SkillSet id="1"/></Skills><Items activeItemSet="1"><ItemSet id="1"/></Items></PathOfBuilding2>`

let root: string
let release: () => void
const open = (): Poe2BuildStore => new Poe2BuildStore({ userDataDir: root })
const levelsIn = async (store: Poe2BuildStore): Promise<(number | null)[]> =>
  (await store.listKept()).map(({ level }) => level)
/** The app just opened: only the build on the screens was read, and the list begins to be. */
async function whileListing(): Promise<{
  store: Poe2BuildStore
  listing: Promise<(number | null)[]>
}> {
  const store = open()
  await store.getSaved()
  disk.hold = new Promise((resolve) => (release = resolve))
  const listing = levelsIn(store)
  await new Promise((resolve) => setTimeout(resolve, 50))
  disk.hold = null
  return { store, listing }
}

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), 'poe2-kept-shelf-'))
  const store = open()
  await store.importText(xmlOf('Witch', 40), 'Witch.xml')
  await store.importText(xmlOf('Monk', 12), 'Monk.xml')
})
afterEach(() => rm(root, { recursive: true, force: true }))

it('a build taken out while the list is being read does not come back', async () => {
  const [, witch] = await open().listKept()
  const { store, listing } = await whileListing()
  await store.remove(witch!.id)
  release()
  expect(await listing).toEqual([12])
  expect(await levelsIn(store)).toEqual([12])
})

it('a build brought meanwhile stays as it came, and so does the one before', async () => {
  const [, witch] = await open().listKept()
  const { store, listing } = await whileListing()
  await store.use(witch!.id)
  await store.importText(xmlOf('Witch', 41), 'Witch.xml')
  release()
  await listing
  expect(await levelsIn(store)).toEqual([41, 40, 12])
})
