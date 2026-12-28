import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Poe2Build } from '../../../shared/poe2/build'
import { toGameRequest, type ToGameRequest } from '../../../shared/poe2/to-game'
import { plannerGameDataReader } from '../build/planner-game-data'
import { parsePob2Xml } from '../build/pob-parser'
import { getPobEngineResourcePaths } from '../engine/pob-engine-paths'
import { buildFileName, FileInTheWay, putFile } from './game-file'
import { gamePlace } from './game-place'
import { nameOf } from './planner-text'
import { ToGameDesk } from './to-game-desk'

const gameData = plannerGameDataReader(getPobEngineResourcePaths().pobRoot)
const NAME = 'Invented.build'

const withGems = (gems: string): Poe2Build =>
  parsePob2Xml(
    `<PathOfBuilding2><Build level="40" targetVersion="0_1" className="Witch" ascendClassName="Lich" mainSocketGroup="1"/><Tree activeSpec="1"><Spec treeVersion="1_0" classInternalId="1" ascendancyInternalId="Witch3" nodes=""/></Tree><Skills activeSkillSet="1"><SkillSet id="1"><Skill enabled="true">${gems}</Skill></SkillSet></Skills><Items activeItemSet="1"><ItemSet id="1"/></Items></PathOfBuilding2>`,
    { kind: 'file', importedAt: '2026-01-01T00:00:00.000Z', fileName: 'Invented.xml' }
  )
const gem = (name: string, id: string): string =>
  `<Gem nameSpec="${name}" gemId="Metadata/Items/Gems/${id}" level="5" quality="0" enabled="true"/>`
const BUILD = withGems(gem('Contagion', 'SkillGemContagion'))
const CHANGED = withGems(gem('Essence Drain', 'SkillGemEssenceDrain'))

let root: string
let folder: string
let current: Poe2Build
let kept: string
let game: string | null
let desk: ToGameDesk
beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), 'poe2-to-game-'))
  folder = path.join(root, 'BuildPlanner')
  const data = path.join(root, 'data')
  await Promise.all([mkdir(folder), mkdir(data)])
  current = BUILD
  kept = 'first'
  game = root
  desk = new ToGameDesk({
    gameData,
    tree: async () => null,
    place: gamePlace(async () => game),
    store: {
      listKept: async () => [{ id: kept, current: true }] as never,
      getCurrent: async () => current,
      getCurrentXml: async () => '<xml/>',
      getUserDataDir: () => data,
      folder: async () => data
    }
  })
})
afterEach(() => rm(root, { recursive: true, force: true }))

const pick = async (): Promise<string> => folder
async function save(to: ToGameRequest['to'], pickFolder: () => Promise<string | null> = pick) {
  const look = await desk.look()
  return desk.save({ id: look!.id, notes: {}, to }, pickFolder)
}
const contentOf = (name: string): Promise<string> => readFile(path.join(folder, name), 'utf8')

it('writes, tells when the build changed, and updates its own file without asking', async () => {
  expect((await desk.look())?.written).toBeNull()
  expect(await save('folder')).toEqual({ status: 'saved', fileName: NAME, isInGame: true })
  expect((await desk.look())?.written).toMatchObject({ fileName: NAME, isOld: false })
  current = CHANGED
  expect((await desk.look())?.written).toMatchObject({ fileName: NAME, isOld: true })
  expect(await contentOf(NAME)).toContain('SkillGemContagion')
  expect(await save('same')).toEqual({ status: 'saved', fileName: NAME, isInGame: true })
  expect(await contentOf(NAME)).toContain('SkillGemEssenceDrain')
  expect(await readdir(folder)).toEqual([NAME])
})

it('asks before a file it did not write, and leaves it alone until answered', async () => {
  await writeFile(path.join(folder, NAME), 'somebody’s')
  expect(await save('folder')).toEqual({ status: 'asks', fileName: NAME })
  expect(await contentOf(NAME)).toBe('somebody’s')
  expect(await save('beside')).toEqual({
    status: 'saved',
    fileName: 'Invented (2).build',
    isInGame: true
  })
  expect(await contentOf(NAME)).toBe('somebody’s')
  // An answer is good only once.
  expect(await save('replace')).toEqual({ status: 'cancelled' })
  expect(await contentOf(NAME)).toBe('somebody’s')
  await save('folder')
  expect(await save('replace')).toEqual({ status: 'saved', fileName: NAME, isInGame: true })
  expect(await contentOf(NAME)).toContain('SkillGemContagion')
})

it('asks again when its own file, or the one it asked about, was changed by somebody', async () => {
  await save('folder')
  await writeFile(path.join(folder, NAME), 'changed by hand')
  expect(await save('same')).toEqual({ status: 'asks', fileName: NAME })
  await writeFile(path.join(folder, NAME), 'changed again')
  expect(await save('replace')).toEqual({ status: 'asks', fileName: NAME })
  expect(await contentOf(NAME)).toBe('changed again')
})

it('writes nothing when the window is closed, or the build changed behind it', async () => {
  expect(await save('folder', async () => null)).toEqual({ status: 'cancelled' })
  const changing = async (): Promise<string> => {
    current = CHANGED
    return folder
  }
  expect(await save('folder', changing)).toEqual({ status: 'build-changed' })
  expect(await readdir(folder)).toEqual([])
})

it('leaves no piece of a file behind when it cannot write', async () => {
  const quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
  await mkdir(path.join(folder, NAME))
  expect(await save('folder')).toEqual({ status: 'asks', fileName: NAME })
  expect(await save('replace')).toEqual({ status: 'failed' })
  expect(await save('folder', async () => path.join(root, 'gone'))).toEqual({ status: 'failed' })
  expect(await readdir(folder)).toEqual([NAME])
  quiet.mockRestore()
})

it('does not take the place of a file that came while it wrote', async () => {
  const filePath = path.join(folder, NAME)
  await writeFile(filePath, 'came first')
  await expect(putFile(filePath, 'late', null)).rejects.toBeInstanceOf(FileInTheWay)
  await expect(putFile(filePath, 'late', 'another digest')).rejects.toBeInstanceOf(FileInTheWay)
  expect(await contentOf(NAME)).toBe('came first')
  expect(await readdir(folder)).toEqual([NAME])
})

it('makes a name Windows takes and stays in the folder', () => {
  expect(buildFileName('..\\..\\Lich: "novo"?')).toBe('Lich novo.build')
  expect(buildFileName('CON')).toBe('Build CON.build')
  expect(buildFileName(' ... ')).toBe('Build.build')
})

it('takes no place from the window', () => {
  const request = { id: 'a', notes: {}, to: 'folder' }
  expect(toGameRequest(request)).toEqual(request)
  expect(toGameRequest({ ...request, path: 'C:\\x.build' })).toBeNull()
  expect(toGameRequest({ ...request, to: 'C:\\x.build' })).toBeNull()
  expect(toGameRequest({ ...request, notes: { a: 'x'.repeat(1_001) } })).toBeNull()
})

it('says it wrote the file even when it cannot remember where', async () => {
  const quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
  await mkdir(path.join(root, 'data', 'poe2-to-game.json'))
  expect(await save('folder')).toEqual({ status: 'saved', fileName: NAME, isInGame: true })
  expect(await contentOf(NAME)).toContain('SkillGemContagion')
  quiet.mockRestore()
})

it('never takes the file of another build for its own, though the class or the name is the same', async () => {
  await save('folder')
  const first = await contentOf(NAME)
  kept = 'another'
  current = { ...CHANGED, source: { ...CHANGED.source, fileName: 'Another.xml' } as never }
  expect((await desk.look())?.written).toBeNull()
  expect(await save('same')).not.toMatchObject({ status: 'saved' })
  current = { ...CHANGED, character: { ...CHANGED.character, ascendancy: 'Infernalist' } }
  expect((await desk.look())?.written).toBeNull()
  expect(await save('folder')).toEqual({ status: 'asks', fileName: NAME })
  expect(await contentOf(NAME)).toBe(first)
})

it('makes no name with half a letter, or one Windows keeps for itself', () => {
  for (const name of ['CON .x', 'con', 'COM¹', 'lpt9.old', 'CONIN$', 'Aux.']) {
    expect(buildFileName(name)).toMatch(/^Build /)
  }
  expect(buildFileName('Console Ação 🔥')).toBe('Console Ação 🔥.build')
  const fileName = `${'a'.repeat(79)}🔥🔥.xml`
  const build = { ...BUILD, source: { ...BUILD.source, fileName } as never }
  expect(nameOf(build)).toBe('a'.repeat(79))
})
