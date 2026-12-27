import type * as Files from 'node:fs/promises'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { filterSteps, FILTER_STEPS_FILE } from '../session-help/filter-steps-file'
import { Poe2BuildStore } from './build-store'
import { buildsOnDisk, KEPT_LIST_FILE } from './kept-list'

/** Refused until this moment, as Windows does while a backup reads the file. */
const held = vi.hoisted(() => ({ until: 0, only: '' }))
vi.mock('node:fs/promises', async (load) => {
  const real = await load<typeof Files>()
  const readFile = async (...all: Parameters<typeof real.readFile>) => {
    if (Date.now() < held.until && String(all[0]).endsWith(held.only)) {
      throw Object.assign(new Error('held'), { code: 'EBUSY' })
    }
    return real.readFile(...all)
  }
  return { ...real, readFile }
})

// The waits of who asks again, without the time they take.
vi.mock('node:timers/promises', () => ({
  setTimeout: (ms: number) => new Promise((done) => setTimeout(done, held.only ? 0 : ms))
}))

let folder: string
beforeEach(async () => {
  folder = await mkdtemp(path.join(tmpdir(), 'poe2-kept-held-'))
  await mkdir(folder, { recursive: true })
})
afterEach(async () => {
  held.until = 0
  held.only = ''
  await rm(folder, { recursive: true, force: true })
})

it('waits for the names, the marks and the filter step that a backup holds when the app opens', async () => {
  const list = { version: 1, current: 'first', builds: { first: { label: 'Mine', marked: [7] } } }
  await writeFile(path.join(folder, KEPT_LIST_FILE), JSON.stringify(list))
  await writeFile(path.join(folder, FILTER_STEPS_FILE), JSON.stringify({ of: { me: { step: 3 } } }))
  held.until = Date.now() + 3000
  const [found, steps] = await Promise.all([buildsOnDisk(folder), filterSteps(folder).read()])
  expect(found.list.builds.first).toMatchObject({ label: 'Mine', marked: [7] })
  expect(steps.of.me?.step).toBe(3)
}, 20_000)

it('writes over no name and no mark when the list is held for longer than the app waits', async () => {
  const xml = (level: number, name: string): string =>
    `<PathOfBuilding2><Build level="${level}" targetVersion="0_1" className="${name}" ascendClassName="" mainSocketGroup="1"/><Tree activeSpec="1"><Spec title="A" treeVersion="1_0" nodes=""/></Tree><Skills activeSkillSet="1"><SkillSet id="1"/></Skills><Items activeItemSet="1"><ItemSet id="1"/></Items></PathOfBuilding2>`
  const before = new Poe2BuildStore({ userDataDir: folder })
  const witch = await before.importText(xml(40, 'Witch'), 'Witch.xml')
  await before.edits.keepMarked(witch.source.importedAt, [7])
  const monk = await before.importText(xml(3, 'Monk'), 'Monk.xml')
  const listFile = path.join(folder, KEPT_LIST_FILE)
  const kept = await readFile(listFile, 'utf8')

  held.only = KEPT_LIST_FILE
  held.until = Infinity
  const store = new Poe2BuildStore({ userDataDir: folder })
  expect(await store.getCurrent()).not.toBeNull()
  await expect(store.edits.keepMarked(monk.source.importedAt, [9])).rejects.toThrow()
  held.until = 0
  expect(await readFile(listFile, 'utf8')).toBe(kept)

  // Free again: what is done now stands beside what was there.
  await store.edits.keepMarked(monk.source.importedAt, [9])
  const { builds } = JSON.parse(await readFile(listFile, 'utf8'))
  const marks = Object.values(builds).map((one) => (one as { marked: unknown }).marked)
  expect(marks).toEqual([[7], [9]])
})
