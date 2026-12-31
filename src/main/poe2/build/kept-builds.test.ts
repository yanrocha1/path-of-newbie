import { access, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { MOST_KEPT_BUILDS } from '../../../shared/poe2/build'
import { SwapHistory } from '../swap/swap-history'
import { Poe2BuildStore } from './build-store'
import { saveFollow, readFollow } from './follow-file'
import { KEPT_FOLDER, KEPT_LIST_FILE, POE2_BUILD_STORAGE_FILE } from './kept-list'

const xmlOf = (className: string, ascendancy: string, level: number): string =>
  `<PathOfBuilding2><Build level="${level}" targetVersion="0_1" className="${className}" ascendClassName="${ascendancy}" mainSocketGroup="1"/><Tree activeSpec="1"><Spec title="A" treeVersion="1_0" nodes=""/><Spec title="B" treeVersion="1_0" nodes="1"/></Tree><Skills activeSkillSet="1"><SkillSet id="1"/></Skills><Items activeItemSet="1"><ItemSet id="1"/></Items></PathOfBuilding2>`
const LICH = xmlOf('Witch', 'Lich', 40)
const HUNTER = xmlOf('Mercenary', 'Witchhunter', 3)

let root: string
const open = (): Poe2BuildStore => new Poe2BuildStore({ userDataDir: root })
const namesIn = async (store: Poe2BuildStore): Promise<string[]> =>
  (await store.listKept()).map(({ name }) => name)

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), 'poe2-kept-builds-'))
})
afterEach(() => rm(root, { recursive: true, force: true }))

it('keeps the build there was when another comes, and gives it back whole', async () => {
  // As the versions with only one build left it.
  const first = await open().importText(LICH, 'Lich.xml')
  await rm(path.join(root, KEPT_LIST_FILE))
  const store = open()
  await store.importText(HUNTER, 'Hunter.xml')
  expect(await namesIn(store)).toEqual(['Hunter', 'Lich'])

  const [, lich] = await store.listKept()
  expect(await store.use(lich!.id)).toEqual(first)
  expect(await open().getSaved()).toEqual({ build: first, xml: LICH })
  expect(await namesIn(open())).toEqual(['Lich', 'Hunter'])
})

it('keeps the one before whole beside another version of it, and takes the same content as the same', async () => {
  const store = open()
  const { source } = await store.importText(LICH, 'Lich.xml')
  const stage = { itemSetId: '1', skillSetId: '1', weaponSet: 1, treeIndex: 2 } as const
  await store.edits.keepStage(source.importedAt, stage)
  await store.importText(HUNTER, 'Hunter.xml')
  expect((await store.importText(LICH, 'Lich.xml')).source.importedAt).toBe(source.importedAt)
  await store.edits.keepMarked(source.importedAt, [1])
  await store.edits.rename('first', 'Meu Lich')
  const lich = await store.getSaved()
  const folder = await store.folder()
  await writeFile(path.join(folder, 'poe2-leveling.json'), 'of the AI')
  const other = await store.importText(xmlOf('Witch', 'Lich', 41), 'Lich.xml')
  expect(other.source.importedAt).not.toBe(source.importedAt)
  const kept = await open().listKept()
  expect(
    kept.map(({ name, label, level, stage: of, marked }) => [label || name, level, of, marked])
  ).toEqual([
    ['Lich', 41, null, null],
    ['Meu Lich', 40, stage, [1]],
    ['Hunter', 3, null, null]
  ])
  await store.use('first')
  expect(await store.getSaved()).toEqual(lich)
  expect(await store.folder()).toBe(folder)
  expect(await readFile(path.join(folder, 'poe2-leveling.json'), 'utf8')).toBe('of the AI')
  // An old copy of a build that went on is not that build any more.
  await store.importText(LICH, 'Lich.xml')
  expect(await store.listKept()).toHaveLength(3)
})

it('gives each build its own swaps and its own file to follow', async () => {
  const store = open()
  const history = new SwapHistory(() => store.folder())
  await store.importText(LICH, 'Lich.xml')
  const lichFolder = await store.folder()
  await saveFollow(lichFolder, { ...(await readFollow(lichFolder)), on: false })
  await store.importText(HUNTER, 'Hunter.xml')
  const folder = await store.folder()
  expect(folder).not.toBe(lichFolder)
  await writeFile(path.join(folder, 'poe2-build-swaps.json'), 'of the hunter')
  await history.clear()
  await expect(access(path.join(folder, 'poe2-build-swaps.json'))).rejects.toThrow()

  // Taken out, it leaves nothing, and the one before is on the screens again.
  await store.clear()
  await expect(access(folder)).rejects.toThrow()
  expect(await store.getCurrentXml()).toBe(LICH)
  await store.clear()
  expect(await open().getSaved()).toBeNull()
  expect((await readFollow(root)).on).toBe(false)
})

it('opens the others when the list or one build is damaged', async () => {
  const store = open()
  await store.importText(LICH, 'Lich.xml')
  await store.importText(HUNTER, 'Hunter.xml')
  const hunter = path.join(await store.folder(), POE2_BUILD_STORAGE_FILE)

  await writeFile(path.join(root, KEPT_LIST_FILE), '{"version":1,"cur')
  expect((await namesIn(open())).toSorted()).toEqual(['Hunter', 'Lich'])

  await writeFile(hunter, '{"character":')
  const reopened = open()
  expect(await reopened.getCurrentXml()).toBe(LICH)
  expect(await namesIn(reopened)).toEqual(['Lich'])
  // Nothing is written over the damaged one.
  await reopened.importText(HUNTER, 'Hunter.xml')
  expect(await readFile(hunter, 'utf8')).toBe('{"character":')
})

it('stays with the build there was when the disk refuses the change', async () => {
  const store = open()
  await store.importText(LICH, 'Lich.xml')
  await rm(path.join(root, KEPT_LIST_FILE))
  await mkdir(path.join(root, KEPT_LIST_FILE, 'in the way'), { recursive: true })
  await expect(store.importText(HUNTER, 'Hunter.xml')).rejects.toMatchObject({ code: 'not-saved' })
  expect(await store.getCurrentXml()).toBe(LICH)
  expect(await namesIn(open())).toEqual(['Lich'])
})

it('says when there is no room, and takes none out by itself', async () => {
  const store = open()
  for (let n = 0; n < MOST_KEPT_BUILDS; n += 1) {
    await store.importText(HUNTER, `Hunter ${n}.xml`)
  }
  await expect(store.importText(LICH, 'Lich.xml')).rejects.toMatchObject({ code: 'too-many' })
  await store.importText(HUNTER, 'Hunter 0.xml')
  const last = await store.getSaved()
  const newer = xmlOf('Mercenary', 'Witchhunter', 4)
  await expect(store.importText(newer, 'Hunter 0.xml')).rejects.toMatchObject({ code: 'too-many' })
  expect(await store.getSaved()).toEqual(last)
  expect(await store.listKept()).toHaveLength(MOST_KEPT_BUILDS)
})

it('takes only a kept id: never a place on the disk', async () => {
  const store = open()
  await store.importText(LICH, 'Lich.xml')
  await mkdir(path.join(root, KEPT_FOLDER), { recursive: true })
  await store.remove('../outside')
  await expect(store.use('..')).rejects.toMatchObject({ code: 'bad-file' })
  expect(await namesIn(store)).toEqual(['Lich'])
})

it('names the builds that came by a code, so one is told from the other', async () => {
  const withGem = (className: string, ascendancy: string, gem: string): string =>
    xmlOf(className, ascendancy, 40).replace(
      '<SkillSet id="1"/>',
      `<SkillSet id="1"><Skill enabled="true" mainActiveSkill="1"><Gem nameSpec="${gem}" enabled="true" level="1" quality="0"/></Skill></SkillSet>`
    )
  const store = open()
  await store.importCode(withGem('Witch', 'Lich', 'Spark'))
  await store.importCode(withGem('Witch', 'Lich', 'Contagion'))
  await store.importCode(xmlOf('Mercenary', 'None', 3))
  await store.importCode(withGem('Huntress', 'Ritualist', 'Spectre: {0}'))
  expect(await namesIn(store)).toEqual([
    'Ritualist · Spectre',
    'Mercenary',
    'Lich · Contagion',
    'Lich · Spark'
  ])
  // The name the person gives stays theirs, and the origin still says it was a code.
  const [, , contagion] = await store.listKept()
  await store.edits.rename(contagion!.id, 'Peste')
  const [, , renamed] = await open().listKept()
  expect(renamed).toMatchObject({ label: 'Peste', origin: { kind: 'code' } })
})
