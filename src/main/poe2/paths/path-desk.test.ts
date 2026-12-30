import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { pathNumbersIn, type PathNumbers } from '../../../shared/poe2/paths'
import type { SwapCard } from '../../../shared/poe2/swap'
import { Poe2BuildStore } from '../build/build-store'
import { POE2_BUILD_STORAGE_FILE } from '../build/kept-list'
import { parsePob2Xml } from '../build/pob-parser'
import { fingerprintXml } from '../engine/pob-engine-xml'
import { savedFiles } from '../saved-data/saved-files'
import { SwapHistory } from '../swap/swap-history'
import type { NewPath } from './new-path'
import { PathDesk } from './path-desk'
import { PATHS_FOLDER, PRISTINE } from './path-files'
import type { PathMeter } from './path-meter'

type Made = { readonly boots?: string; readonly early?: string; readonly late?: string }
const xmlOf = ({ boots = 'Straw Sandals', early = '1,2', late = '1,2,3' }: Made = {}): string =>
  `<PathOfBuilding2><Build level="82" targetVersion="0_1" className="Witch" ascendClassName="Lich" mainSocketGroup="1"/><Tree activeSpec="2"><Spec title="Level 30" treeVersion="1_0" nodes="${early}"/><Spec title="Level 80" treeVersion="1_0" nodes="${late}"/></Tree><Skills activeSkillSet="1"><SkillSet id="1"/></Skills><Items activeItemSet="1"><Item id="1">Rarity: RARE\nMade Up\n${boots}\nItem Level: 60\nImplicits: 0\n+30 to maximum Life</Item><ItemSet id="1"><Slot name="Boots" itemId="1"/></ItemSet></Items></PathOfBuilding2>`

const GUIDE = xmlOf()
const SWAPPED = xmlOf({ boots: 'Iron Greaves' })
const OTHER = xmlOf({ late: '1,2,4,5' })

/** A pretend engine: the level of the numbers is how many points the stage has. */
const measure: PathMeter = async ({ build, selection }) => {
  const points = build.sets.trees[selection.treeIndex - 1]!.nodes.length
  return numbers(points * 100)
}
const numbers = (life: number): PathNumbers => pathNumbersIn({ level: 82, values: { life } })!

let root: string
let store: Poe2BuildStore
let desk: PathDesk
const open = (): void => {
  store = new Poe2BuildStore({ userDataDir: root })
  desk = new PathDesk({ store, measure, changed: () => {} })
}
const newPath = (change: Partial<NewPath> = {}): NewPath => ({
  name: 'More minions',
  xml: OTHER,
  over: { xml: GUIDE },
  since: null,
  before: numbers(1),
  after: numbers(2),
  ...change
})
/** As the swap desk saves an accepted swap. */
async function swap(id: string, next: string): Promise<void> {
  const { build, xml } = (await store.getSaved())!
  const history = new SwapHistory(() => store.folder())
  const card = { kind: 'item' } as unknown as SwapCard
  await store.saveOver(xml!, parsePob2Xml(next, build.source), next, () =>
    history.keep({ id, card, after: fingerprintXml(next) }, { xml: xml!, build })
  )
}
const inUse = async (): Promise<string> =>
  (await desk.list('first')).find(({ current }) => current)!.id
const offered = async (change?: Partial<NewPath>): Promise<string> => {
  const answer = await desk.offer(newPath(change))
  if (!answer.ok) {
    throw new Error(answer.reason)
  }
  return answer.id
}

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), 'poe2-paths-'))
  open()
  await store.importText(GUIDE, 'Lich.xml')
})
afterEach(() => rm(root, { recursive: true, force: true }))

it('keeps the original as the guide has it, whatever is accepted over it', async () => {
  await swap('one', SWAPPED)
  expect((await desk.list('first')).map(({ id, kind, current }) => [id, kind, current])).toEqual([
    ['original', 'original', false],
    ['swaps', 'swaps', true]
  ])
  await desk.use('first', 'original')
  expect(await store.getCurrentXml()).toBe(GUIDE)

  // A swap over the original begins a path of its own, and the first swaps stay as they were.
  await swap('two', OTHER)
  open()
  expect(await store.getCurrentXml()).toBe(OTHER)
  await desk.use('first', 'original')
  expect(await store.getCurrentXml()).toBe(GUIDE)
  await desk.use('first', 'swaps')
  expect(await store.getCurrentXml()).toBe(SWAPPED)
  expect(await new SwapHistory(await store.folder()).behind(SWAPPED)).toMatchObject([{ id: 'one' }])
})

it('finds the original behind the swaps of a version without paths', async () => {
  await swap('one', SWAPPED)
  await rm(path.join(root, PATHS_FOLDER), { recursive: true })
  open()
  expect((await desk.list('first')).map(({ id }) => id)).toEqual(['original', 'swaps'])
  await desk.use('first', 'original')
  expect(await store.getCurrentXml()).toBe(GUIDE)
})

it('has no path of swaps once all of them are taken back', async () => {
  await swap('one', SWAPPED)
  const { build } = (await store.getSaved())!
  await store.saveOver(SWAPPED, parsePob2Xml(GUIDE, build.source), GUIDE)
  expect((await desk.list('first')).map(({ id, current }) => [id, current])).toEqual([
    ['original', true]
  ])
})

it('changes path without losing the stage, the points, the names or who the build is', async () => {
  const { source } = (await store.getCurrent())!
  const stage = { itemSetId: '1', skillSetId: '1', weaponSet: 1, treeIndex: 1 } as const
  await store.edits.keepStage(source.importedAt, stage)
  await store.edits.keepMarked(source.importedAt, [1, 2])
  await store.edits.rename('first', 'My Lich')
  const id = await offered()
  const [before] = await store.listKept()
  const ownFolder = await store.ownFolder()

  await desk.use('first', id)
  open()
  // The shopping list stays with the build: their money and what they bought are of no path.
  expect(await store.ownFolder()).toBe(ownFolder)
  expect(await store.folder()).not.toBe(ownFolder)
  expect(await store.getCurrentXml()).toBe(OTHER)
  const [after] = await store.listKept()
  expect(after).toMatchObject({ stage, marked: [1, 2], label: 'My Lich', characters: [] })
  // Its conversation, its Atlas and its pieces are found by this one.
  expect(after!.owner.exact[0]).toBe(before!.owner.exact[0])
  expect((await store.getCurrent())!.source).toEqual(source)
})

it('shows an offer only to its conversation until it is kept or used', async () => {
  const id = await offered({ name: '  More\nminions ' })
  expect(await desk.list('first')).toHaveLength(1)
  expect(await desk.get(id)).toMatchObject({
    kept: false,
    isHere: true,
    isOld: false,
    before: { values: { life: 1 } },
    after: { values: { life: 2 } },
    path: { name: 'More minions', changes: { list: [{ kind: 'points', out: 1, in: 2 }] } }
  })
  expect(await desk.keep(id)).toEqual({ ok: true })
  expect(await inUse()).toBe('original')
  expect((await desk.list('first')).map((one) => one.id)).toEqual(['original', id])

  await store.importText(xmlOf({ late: '1,2,3,9' }), 'Lich.xml', { into: 'first' })
  expect(await desk.get(id)).toMatchObject({ isOld: true })
})

it('refuses a path of a stage on that changes one before it', async () => {
  expect(await desk.offer(newPath({ since: '2' }))).toMatchObject({ ok: true })
  const early = { since: '2', xml: xmlOf({ early: '1,7', late: '1,2,4' }) }
  expect(await desk.offer(newPath(early))).toEqual({ ok: false, reason: 'changes-earlier' })
  expect(await desk.offer(newPath({ since: '9' }))).toEqual({
    ok: false,
    reason: 'changes-earlier'
  })
  expect(await desk.offer(newPath({ xml: GUIDE }))).toEqual({ ok: false, reason: 'no-change' })
  const ranger = OTHER.replace('className="Witch"', 'className="Ranger"')
  expect(await desk.offer(newPath({ xml: ranger }))).toEqual({ ok: false, reason: 'other-class' })
  // Measured against an original that is no longer that one.
  expect(await desk.offer(newPath({ over: { xml: SWAPPED } }))).toEqual({
    ok: false,
    reason: 'no-build'
  })
  expect(await desk.offer(newPath({ xml: '<x/>' }))).toEqual({ ok: false, reason: 'unreadable' })
})

it('takes a path out for good, never the original, and leaves the original in its place', async () => {
  const id = await offered()
  await desk.use('first', id)
  expect(await desk.remove('first', 'original')).toEqual({ ok: false, reason: 'gone' })
  expect(await desk.remove('first', id)).toEqual({ ok: true })
  expect(await store.getCurrentXml()).toBe(GUIDE)
  expect(await desk.get(id)).toBeNull()

  await swap('one', SWAPPED)
  expect(await desk.remove('first', 'swaps')).toEqual({ ok: true })
  open()
  expect(await store.getCurrentXml()).toBe(GUIDE)
  expect(await desk.list('first')).toHaveLength(1)
})

it('takes a new version of the file into the original and leaves the person on their path', async () => {
  const id = await offered()
  await desk.use('first', id)
  const told: unknown[] = []
  store.subscribe((build) => told.push(build))
  const newer = xmlOf({ late: '1,2,3,6' })
  const { source } = (await store.getCurrent())!
  expect(await store.original.getCurrentXml()).toBe(GUIDE)
  expect(await store.original.saveOver(GUIDE, parsePob2Xml(newer, source), newer)).toBe(true)
  expect(told).toEqual([])
  expect(await store.getCurrentXml()).toBe(OTHER)
  await desk.use('first', 'original')
  expect(await store.getCurrentXml()).toBe(newer)
})

it('keeps the swaps as a path when the person brings the build again', async () => {
  await swap('one', SWAPPED)
  const newer = xmlOf({ late: '1,2,3,6' })
  // By itself the new one stays beside, and the swaps are where they were.
  await store.importText(newer, 'Lich.xml')
  expect(await store.listKept()).toHaveLength(2)
  await store.use('first')
  expect(await store.getCurrentXml()).toBe(SWAPPED)
  // What is on the screens, brought as a file, is the same build and moves nothing.
  await store.importText(SWAPPED, 'Lich.xml')
  expect((await desk.list('first')).map(({ id, current }) => [id, current])).toEqual([
    ['original', false],
    ['swaps', true]
  ])
  await store.importText(newer, 'Lich.xml', { into: 'first' })
  expect(await store.getCurrentXml()).toBe(newer)
  const [original, swaps] = await desk.list('first')
  expect(original).toMatchObject({ id: 'original', current: true })
  expect(swaps).toMatchObject({ kind: 'swaps' })
  await desk.use('first', swaps!.id)
  expect(await store.getCurrentXml()).toBe(SWAPPED)
  expect(await new SwapHistory(await store.folder()).behind(SWAPPED)).toHaveLength(1)
})

it('goes back to the build itself when the path in use does not open', async () => {
  const id = await offered()
  await desk.use('first', id)
  await writeFile(path.join(root, PATHS_FOLDER, id, POE2_BUILD_STORAGE_FILE), 'cut sho')
  open()
  expect(await store.getCurrentXml()).toBe(GUIDE)
  expect(await inUse()).toBe('original')
})

it('leaves nothing of the paths when the build is taken out', async () => {
  await swap('one', SWAPPED)
  await offered()
  expect(await savedFiles(root)).toContain(`${PATHS_FOLDER}/${PRISTINE}/${POE2_BUILD_STORAGE_FILE}`)
  await store.clear()
  await expect(readFile(path.join(root, PATHS_FOLDER, PRISTINE))).rejects.toThrow('ENOENT')
})

it('compares two paths by the same engine, and by what was told when it cannot', async () => {
  const id = await offered()
  await desk.keep(id)
  expect(await desk.compare('first', 'original', id)).toMatchObject({
    before: { values: { life: 300 } },
    after: { values: { life: 400 } }
  })
  const without = new PathDesk({ store, measure: async () => null, changed: () => {} })
  expect(await without.compare('first', 'original', id)).toMatchObject({
    before: { values: { life: 1 } },
    after: { values: { life: 2 } }
  })
})

it('has room for twelve paths, kept or used, and says so without changing the one in use', async () => {
  const ids: string[] = []
  for (let at = 0; at < 12; at += 1) {
    ids.push(await offered({ xml: xmlOf({ late: `1,2,${at + 10}` }) }))
    expect(await desk.keep(ids[at]!)).toEqual({ ok: true })
  }
  const more = await offered()
  expect(await desk.keep(more)).toEqual({ ok: false, reason: 'too-many' })
  expect(await desk.use('first', more)).toBe('full')
  expect(await store.getCurrentXml()).toBe(GUIDE)
  expect(await desk.get(more)).toMatchObject({ kept: false })
  // One that is already the person's always goes on.
  expect(await desk.use('first', ids[0]!)).not.toBe('full')

  await desk.remove('first', ids[1]!)
  expect(await desk.use('first', more)).not.toBe('full')
  expect(await store.getCurrentXml()).toBe(OTHER)
})

it('forgets with the conversations what they offered and nobody kept, and nothing else', async () => {
  const [left, kept, used] = [await offered(), await offered(), await offered()]
  const apart = await offered({ over: null })
  await desk.keep(kept)
  await desk.use('first', used)
  expect(await desk.forgetOffers()).toBe(true)
  expect(await desk.get(left)).toBeNull()
  expect(await desk.get(apart)).toBeNull()
  await expect(readFile(path.join(root, PATHS_FOLDER, left))).rejects.toThrow('ENOENT')
  expect((await desk.list('first')).map(({ id }) => id).toSorted()).toEqual(
    ['original', kept, used].toSorted()
  )
  expect(await store.getCurrentXml()).toBe(OTHER)
})
