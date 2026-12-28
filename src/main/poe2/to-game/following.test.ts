import { mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import type { Poe2Build } from '../../../shared/poe2/build'
import type { ToGameRequest } from '../../../shared/poe2/to-game'
import { plannerGameDataReader } from '../build/planner-game-data'
import { parsePob2Xml } from '../build/pob-parser'
import { getPobEngineResourcePaths } from '../engine/pob-engine-paths'
import { USED_BUILDS_FILE } from '../use-build/used-file'
import { gamePlace } from './game-place'
import { ToGameDesk } from './to-game-desk'

const gameData = plannerGameDataReader(getPobEngineResourcePaths().pobRoot)
const NAME = 'Invented.build'

const withGem = (name: string, fileName = 'Invented.xml'): Poe2Build =>
  parsePob2Xml(
    `<PathOfBuilding2><Build level="40" targetVersion="0_1" className="Witch" ascendClassName="Lich" mainSocketGroup="1"/><Tree activeSpec="1"><Spec treeVersion="1_0" classInternalId="1" ascendancyInternalId="Witch3" nodes=""/></Tree><Skills activeSkillSet="1"><SkillSet id="1"><Skill enabled="true"><Gem nameSpec="${name}" gemId="Metadata/Items/Gems/SkillGem${name.replace(' ', '')}" level="5" quality="0" enabled="true"/></Skill></SkillSet></Skills><Items activeItemSet="1"><ItemSet id="1"/></Items></PathOfBuilding2>`,
    { kind: 'file', importedAt: '2026-01-01T00:00:00.000Z', fileName }
  )
const FIRST = withGem('Contagion')
const CHANGED = withGem('Essence Drain')

let root: string
let data: string
let folder: string
let current: Poe2Build
let kept: string
let desk: ToGameDesk
const open = (): ToGameDesk =>
  new ToGameDesk({
    gameData,
    tree: async () => null,
    place: gamePlace(async () => path.join(root, 'game')),
    store: {
      getCurrent: async () => current,
      getCurrentXml: async () => '<xml/>',
      getUserDataDir: () => data,
      folder: async () => data,
      listKept: async () => [{ id: kept, current: true }] as never
    }
  })
beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), 'poe2-following-'))
  data = path.join(root, 'data')
  folder = path.join(root, 'game', 'BuildPlanner')
  await Promise.all([mkdir(data), mkdir(path.join(root, 'game'))])
  current = FIRST
  kept = 'first'
  desk = open()
})
afterEach(() => rm(root, { recursive: true, force: true }))

const never = async (): Promise<string> => {
  throw new Error('no window opens')
}
async function save(to: ToGameRequest['to']): Promise<string> {
  const look = await desk.look()
  return (await desk.save({ id: look!.id, notes: {}, to }, never)).status
}
const content = (name = NAME): Promise<string> => readFile(path.join(folder, name), 'utf8')

it('goes to the game’s own folder with one press, making BuildPlanner only then', async () => {
  expect(await desk.look()).toMatchObject({ hasPlace: true, offers: true, written: null })
  expect(await readdir(path.join(root, 'game'))).toEqual([])
  expect(await save('game')).toBe('saved')
  expect(await readdir(folder)).toEqual([NAME])
  expect(await desk.look()).toMatchObject({
    offers: false,
    written: { fileName: NAME, isOld: false, follows: true, isTouched: false }
  })
})

it('does not write through a link in the place of the game’s folder', async () => {
  const elsewhere = path.join(root, 'elsewhere')
  await mkdir(elsewhere)
  await symlink(elsewhere, folder, 'junction')
  expect(await desk.look()).toMatchObject({ hasPlace: false, offers: false })
  expect(await save('game')).toBe('cancelled')
  expect(await readdir(elsewhere)).toEqual([])
})

it('follows the build only after the person took it there', async () => {
  current = CHANGED
  expect(await save('follow')).toBe('cancelled')
  expect(await readdir(path.join(root, 'game'))).toEqual([])
  current = FIRST
  await save('game')
  current = CHANGED
  expect(await save('follow')).toBe('saved')
  expect(await content()).toContain('SkillGemEssenceDrain')
  expect(await readdir(folder)).toEqual([NAME])
})

it('does not follow over a file somebody changed, nor make again one they erased', async () => {
  await save('game')
  current = CHANGED
  await writeFile(path.join(folder, NAME), 'changed by hand')
  expect((await desk.look())?.written).toMatchObject({ isTouched: true })
  expect(await save('follow')).toBe('cancelled')
  expect(await content()).toBe('changed by hand')
  await rm(path.join(folder, NAME))
  expect(await save('follow')).toBe('cancelled')
  expect(await readdir(folder)).toEqual([])
})

it('stops when it is turned off, or when the person leaves that file alone', async () => {
  await save('game')
  const first = await content()
  current = CHANGED
  expect(await desk.choose('no-follow')).toEqual({ follows: false })
  expect(await save('follow')).toBe('cancelled')
  desk = open()
  expect(await desk.getChoices()).toEqual({ follows: false })
  await desk.choose('follow')
  await desk.choose('leave-file')
  expect(await save('follow')).toBe('cancelled')
  expect(await content()).toBe(first)
  expect(await save('same')).toBe('saved')
  expect((await desk.look())?.written).toMatchObject({ follows: true })
})

it('goes on with the version the AI made of the build, and back, but never with another build', async () => {
  await save('game')
  const first = await content()
  kept = 'other'
  current = withGem('Essence Drain', 'Other.xml')
  expect(await save('follow')).toBe('cancelled')
  expect(await content()).toBe(first)
  const used = {
    id: '11111111-1111-4111-8111-111111111111',
    name: 'Other',
    character: '',
    level: 40,
    stages: 1,
    before: null,
    isNewer: true,
    sessionId: 'a',
    from: 'first',
    to: 'other',
    plays: null,
    state: 'used',
    isMoved: false
  }
  await writeFile(path.join(data, USED_BUILDS_FILE), JSON.stringify({ version: 1, used: [used] }))
  expect(await save('follow')).toBe('saved')
  expect(await content()).toContain('SkillGemEssenceDrain')
  kept = 'first'
  current = FIRST
  expect(await save('follow')).toBe('saved')
  expect(await content()).toBe(first)
  expect(await readdir(folder)).toEqual([NAME])
})

it('opens what 0.9.0 wrote down: the file is still its own, and follows only after a press', async () => {
  await save('game')
  const saved = path.join(data, 'poe2-to-game.json')
  const [{ path: file, digest, look, owner }] = JSON.parse(await readFile(saved, 'utf8'))
  await writeFile(saved, JSON.stringify([{ path: file, digest, look, owner }]))
  current = CHANGED
  expect((await desk.look())?.written).toEqual({
    fileName: NAME,
    isOld: true,
    follows: false,
    isTouched: false
  })
  expect(await save('follow')).toBe('cancelled')
  expect(await save('same')).toBe('saved')
  current = FIRST
  expect(await save('follow')).toBe('saved')
})

it('offers once for each build, and never again after a no', async () => {
  await desk.choose('offered')
  expect(await desk.look()).toMatchObject({ offers: true })
  desk = open()
  expect(await desk.look()).toMatchObject({ offers: false })
  kept = 'second'
  expect(await desk.look()).toMatchObject({ offers: true })
  await desk.choose('no-offer')
  desk = open()
  kept = 'third'
  expect(await desk.look()).toMatchObject({ offers: false })
})

it('turns nothing on again when its choices are damaged', async () => {
  await save('game')
  await writeFile(path.join(data, 'poe2-to-game-choices.json'), '{')
  current = CHANGED
  expect(await desk.getChoices()).toEqual({ follows: false })
  expect(await save('follow')).toBe('cancelled')
})
