import { cp, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { SwapCard } from '../../../shared/poe2/swap'
import { Poe2BuildStore } from '../build/build-store'
import { KEPT_LIST_FILE, POE2_BUILD_STORAGE_FILE } from '../build/kept-list'
import { parsePob2Xml } from '../build/pob-parser'
import { fingerprintXml } from '../engine/pob-engine-xml'
import { openSavedData } from '../saved-data/open-saved-data'
import { POE2_SWAPS_FILE, SwapHistory } from '../swap/swap-history'
import { PathDesk } from './path-desk'
import { PATHS_FOLDER } from './path-files'

const xmlOf = (nodes: string, className = 'Witch', ascendancy = 'Lich'): string =>
  `<PathOfBuilding2><Build level="82" targetVersion="0_1" className="${className}" ascendClassName="${ascendancy}" mainSocketGroup="1"/><Tree activeSpec="1"><Spec title="A" treeVersion="1_0" nodes="${nodes}"/></Tree><Skills activeSkillSet="1"><SkillSet id="1"/></Skills><Items activeItemSet="1"><ItemSet id="1"/></Items></PathOfBuilding2>`
const GUIDE = xmlOf('1,2')
const SWAPPED = xmlOf('1,2,3')
const OTHER = xmlOf('1,2,4,5')

let root: string
let store: Poe2BuildStore
let desk: PathDesk
const open = (): void => {
  store = new Poe2BuildStore({ userDataDir: root })
  desk = new PathDesk({ store, measure: null, changed: () => {} })
}
/** As the swap desk saves an accepted swap. */
async function swap(next: string): Promise<void> {
  const { build, xml } = (await store.getSaved())!
  const history = new SwapHistory(() => store.folder())
  const card = { kind: 'item' } as unknown as SwapCard
  await store.saveOver(xml!, parsePob2Xml(next, build.source), next, () =>
    history.keep({ id: next, card, after: fingerprintXml(next) }, { xml: xml!, build })
  )
}
async function keepPath(xml: string): Promise<string> {
  const offer = { name: 'Mine', xml, over: { xml: GUIDE }, since: null, before: null, after: null }
  const answer = await desk.offer(offer)
  if (!answer.ok) {
    throw new Error(answer.reason)
  }
  await desk.keep(answer.id)
  return answer.id
}
const paths = async (): Promise<readonly string[]> => (await desk.list('first')).map(({ id }) => id)

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), 'poe2-paths-kept-'))
  open()
  await store.importText(GUIDE, 'Lich.xml')
  await swap(SWAPPED)
})
afterEach(() => rm(root, { recursive: true, force: true }))

it('gives a build none of the paths an older version left in its place', async () => {
  await keepPath(OTHER)
  // As a version without paths takes the first build out: it does not know their folder.
  await cp(path.join(root, PATHS_FOLDER), path.join(root, 'left'), { recursive: true })
  for (const file of [PATHS_FOLDER, POE2_BUILD_STORAGE_FILE, POE2_SWAPS_FILE, KEPT_LIST_FILE]) {
    await rm(path.join(root, file), { recursive: true })
  }
  vi.useFakeTimers({ now: Date.now() + 60_000, toFake: ['Date'] })
  open()
  const hunter = xmlOf('7', 'Mercenary', 'Witchhunter')
  await store.importText(hunter, 'Hunter.xml')
  vi.useRealTimers()
  await cp(path.join(root, 'left'), path.join(root, PATHS_FOLDER), { recursive: true })

  open()
  expect(await paths()).toEqual(['original'])
  await desk.remove('first', 'swaps')
  await desk.use('first', 'original')
  expect(await store.getCurrentXml()).toBe(hunter)
})

it('opens the original when the build with the swaps is damaged, and keeps the other paths', async () => {
  const mine = await keepPath(OTHER)
  vi.spyOn(console, 'error').mockImplementation(() => {})
  await writeFile(path.join(root, POE2_BUILD_STORAGE_FILE), '{"half')
  expect(await openSavedData({ folder: root, version: '1.0.0', ask: async () => 'open' })).toBe(
    true
  )
  open()
  expect(await store.getCurrentXml()).toBe(GUIDE)
  expect(await paths()).toEqual(['original', mine])
})

it('leaves no second path of the same swaps when the new version of the guide is not written', async () => {
  // Nothing can be written where the draft of the build goes.
  await mkdir(path.join(root, `${POE2_BUILD_STORAGE_FILE}.tmp`))
  const bringing = store.importText(xmlOf('1,9'), 'Lich.xml', { into: 'first' })
  await expect(bringing).rejects.toThrow('could not be written')
  open()
  expect(await store.getCurrentXml()).toBe(SWAPPED)
  expect(await paths()).toEqual(['original', 'swaps'])
})

it('keeps the swaps when the followed file is saved again while the person is off them', async () => {
  await desk.use('first', 'original')
  const newer = xmlOf('1,9')
  const { source } = (await store.getCurrent())!
  const over = (await store.original.getCurrentXml())!
  expect(await store.original.saveOver(over, parsePob2Xml(newer, source), newer)).toBe(true)
  expect(await store.getCurrentXml()).toBe(newer)
  const [, swaps] = await paths()
  await desk.use('first', swaps!)
  expect(await store.getCurrentXml()).toBe(SWAPPED)
})
