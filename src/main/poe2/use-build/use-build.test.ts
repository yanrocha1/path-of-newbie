import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { toUseIn } from '../../../shared/poe2/use-build'
import { BuildReader } from '../build/build-reader'
import { Poe2BuildStore } from '../build/build-store'
import { GameFiles } from '../game-files/game-files'
import { UseBuildDesk } from './use-build-desk'
import { runUseBuild, type UseBuildParts } from './use-build-tool'
import { USED_BUILDS_FILE } from './used-file'

const xmlOf = (className: string, ascendancy: string, level: number, notes = ''): string =>
  `<PathOfBuilding2><Build level="${level}" targetVersion="0_1" className="${className}" ascendClassName="${ascendancy}" mainSocketGroup="1"/><Tree activeSpec="1"><Spec title="A" treeVersion="1_0" nodes=""/></Tree><Skills activeSkillSet="1"><SkillSet id="1"/></Skills><Items activeItemSet="1"><ItemSet id="1"/></Items><Notes>${notes}</Notes></PathOfBuilding2>`

let root: string
let game: string
let store: Poe2BuildStore
let desk: UseBuildDesk
let isFull: boolean
let along: string[]

const deskOf = (of: Poe2BuildStore): UseBuildDesk =>
  new UseBuildDesk({
    store: of,
    changed: () => {},
    along: {
      plays: async () => 'char-1',
      pieces: async (from, to) => void along.push(`pieces ${from === to}`),
      marks: async (_from, { folder }) => {
        // Before the list has the new build: what does not get here is not brought.
        await writeFile(path.join(folder, 'marks-went'), 'x')
        along.push('marks')
      }
    }
  })

const parts = (files: GameFiles): UseBuildParts => ({
  desk,
  store,
  reader: new BuildReader({ now: () => new Date().toISOString() }),
  choose: async () => {
    throw new Error('no draft here')
  },
  readFile: (asked, chat) => files.buildFile(asked, chat),
  takeTurn: () => (isFull ? { giveBack: () => {} } : null)
})
let files: GameFiles
const ask = (fields: Record<string, unknown>, tool: 'use_build' | 'list_builds' = 'use_build') =>
  runUseBuild(tool, parts(files), fields, 'chat', new AbortController().signal)
const inUse = async (): Promise<string | undefined> => {
  const [first] = await store.listKept()
  return first && (first.label || first.name)
}
/** The app was killed: nothing it held in memory is left. */
const reopen = (): void => {
  store = new Poe2BuildStore({ userDataDir: path.join(root, 'data') })
  desk = deskOf(store)
}

beforeEach(async () => {
  root = await realpath(await mkdtemp(path.join(tmpdir(), 'poe2-troca-')))
  const documents = path.join(root, 'João', 'OneDrive', 'Documentos')
  game = path.join(documents, 'My Games', 'Path of Exile 2')
  await mkdir(path.join(game, 'BuildPlanner'), { recursive: true })
  await mkdir(path.join(root, 'data'))
  files = new GameFiles({
    userDataDir: path.join(root, 'data'),
    person: {
      documents: [documents],
      homes: [path.join(root, 'João')],
      system: [],
      appData: path.join(root, 'data')
    }
  })
  await files.setMode('game')
  along = []
  isFull = false
  reopen()
  await store.importText(xmlOf('Monk', 'Invoker', 20), 'Monge Trovão.xml')
  await store.importText(xmlOf('Witch', 'Lich', 40), 'Bruxa Maldição.xml')
})
afterEach(() => rm(root, { recursive: true, force: true }))

async function newFile(name = 'Bruxa Maldição corrigida.xml', text?: string): Promise<string> {
  const file = path.join(game, 'BuildPlanner', name)
  await writeFile(file, text ?? xmlOf('Witch', 'Lich', 41, 'nova'))
  return file
}

it('asks first: nothing changes until the click, which switches and keeps the old one', async () => {
  const file = await newFile()
  const answer = await ask({ build: file })
  const id = toUseIn(answer)!
  expect(answer).toContain('NOT IN USE YET')
  // Who does not click has everything as it was.
  expect(await inUse()).toBe('Bruxa Maldição')
  expect(await store.listKept()).toHaveLength(2)
  expect(await desk.get(id)).toMatchObject({
    state: 'waiting',
    before: 'Bruxa Maldição',
    isNewer: true
  })

  // Two clicks in a row bring it once.
  expect(await Promise.all([desk.use(id), desk.use(id)])).toEqual([{ ok: true }, { ok: true }])
  expect(await inUse()).toBe('Bruxa Maldição corrigida')
  const kept = await store.listKept()
  expect(kept).toHaveLength(3)
  expect(kept[0]!.characters).toEqual(['char-1'])
  expect(along).toEqual(['marks', 'pieces false'])
  expect(await desk.moves()).toEqual([{ id, sessionId: 'chat', build: kept[0]!.id }])
  expect(await desk.told('chat')).toContain('now "Bruxa Maldição corrigida"')
  expect(await desk.told('other')).toBeNull()
})

it('takes the name list_files gives, and says why a file is no build', async () => {
  await newFile()
  await newFile('Maldição ruim.build', '{"nada": 1}')
  const listed = (await files.run('list_files', {}, 'chat')).text
  const named = /^(.*Bruxa Maldição corrigida\.xml) \(/m.exec(listed)![1]!
  expect(toUseIn(await ask({ build: named }))).not.toBeNull()
  await expect(
    ask({ build: named.replace('Bruxa Maldição corrigida.xml', 'Maldição ruim.build') })
  ).rejects.toThrow(/could not be used: .*Nothing was changed/)
  await expect(ask({ build: path.join(root, 'data', 'x.build') })).rejects.toThrow(
    /not allowed|no such file/
  )
  await expect(ask({ build: 'Feiticeira' })).rejects.toThrow(/no build "Feiticeira".*Monge Trovão/)
})

it('uses one of the list by its name, with what was its own', async () => {
  expect(await ask({}, 'list_builds')).toMatch(/"Bruxa Maldição" \| Witch, Lich .*IN USE/)
  const id = toUseIn(await ask({ build: 'monge trovão' }))!
  expect(await desk.use(id)).toEqual({ ok: true })
  expect(await inUse()).toBe('Monge Trovão')
  expect(await store.listKept()).toHaveLength(2)
  expect(along).toEqual([])
})

it('switches at once when it may, and the way back is there', async () => {
  isFull = true
  const answer = await ask({ build: await newFile() })
  expect(answer).toContain('DONE')
  expect(await inUse()).toBe('Bruxa Maldição corrigida')
  expect(await desk.goBack(toUseIn(answer)!)).toEqual({ ok: true })
  expect(await inUse()).toBe('Bruxa Maldição')
})

it('goes back to the previous one, also after the app was killed, and the chat goes too', async () => {
  const id = toUseIn(await ask({ build: await newFile() }))!
  await desk.use(id)
  const [now, before] = await store.listKept()
  reopen()
  expect(await desk.get(id)).toMatchObject({ state: 'used', before: 'Bruxa Maldição' })
  // The window had not said that it moved the conversation.
  expect(await desk.moves()).toEqual([{ id, sessionId: 'chat', build: now!.id }])
  await desk.moved(id)
  expect(await desk.moves()).toEqual([])
  expect(await desk.goBack(id)).toEqual({ ok: true })
  expect(await inUse()).toBe('Bruxa Maldição')
  expect((await store.listKept())[0]!.characters).toEqual(['char-1'])
  expect(await desk.moves()).toEqual([{ id, sessionId: 'chat', build: before!.id }])
  expect(await desk.get(id)).toMatchObject({ state: 'undone' })
  expect(await desk.use(id)).toEqual({ ok: true })
  expect(await inUse()).toBe('Bruxa Maldição corrigida')
})

it('killed between the build and the note of it, tells what happened by the build in use', async () => {
  const id = toUseIn(await ask({ build: await newFile() }))!
  await desk.use(id)
  const note = path.join(root, 'data', USED_BUILDS_FILE)
  await writeFile(note, (await readFile(note, 'utf8')).replace('"state":"used"', '"state":"using"'))
  reopen()
  expect(await desk.get(id)).toMatchObject({ state: 'used' })
  expect(await desk.moves()).toHaveLength(1)

  // And before the build: nothing changed, and no conversation goes anywhere.
  await store.use((await store.listKept()).find(({ name }) => name === 'Monge Trovão')!.id)
  await writeFile(note, (await readFile(note, 'utf8')).replace('"state":"used"', '"state":"using"'))
  reopen()
  expect(await desk.moves()).toEqual([])
})

it('a build that could not be brought leaves everything as it was', async () => {
  desk = new UseBuildDesk({
    store,
    changed: () => {},
    along: {
      plays: async () => null,
      pieces: async () => {},
      marks: async () => {
        throw new Error('the disk is full')
      }
    }
  })
  const id = toUseIn(await ask({ build: await newFile() }))!
  await expect(desk.use(id)).rejects.toMatchObject({ code: 'not-saved' })
  expect(await store.listKept()).toHaveLength(2)
  expect(await inUse()).toBe('Bruxa Maldição')
  expect(await desk.get(id)).toMatchObject({ state: 'waiting' })
  expect(await desk.moves()).toEqual([])
})
