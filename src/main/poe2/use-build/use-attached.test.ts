import { link, mkdir, mkdtemp, realpath, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { toUseIn } from '../../../shared/poe2/use-build'
import { AgentSessionAttachmentStore } from '../../native-chat/agent-session-attachments/agent-session-attachment-store'
import { AttachmentDesk } from '../attachments/attachment-desk'
import { setAttachments } from '../attachments/attachments-door'
import { BuildReader } from '../build/build-reader'
import { Poe2BuildStore } from '../build/build-store'
import { GameFiles } from '../game-files/game-files'
import { UseBuildDesk } from './use-build-desk'
import { runUseBuild } from './use-build-tool'

const xmlOf = (level: number): string =>
  `<PathOfBuilding2><Build level="${level}" targetVersion="0_1" className="Witch" ascendClassName="Lich" mainSocketGroup="1"/><Tree activeSpec="1"><Spec title="A" treeVersion="1_0" nodes=""/></Tree><Skills activeSkillSet="1"><SkillSet id="1"/></Skills><Items activeItemSet="1"><ItemSet id="1"/></Items></PathOfBuilding2>`

let root: string
let game: string
let store: Poe2BuildStore
let desk: UseBuildDesk
let files: GameFiles
let attachments: AttachmentDesk
let isFull: boolean
const reader = new BuildReader({ now: () => new Date().toISOString() })

const ask = (build: string, name?: string): Promise<string> =>
  runUseBuild(
    'use_build',
    {
      desk,
      store,
      reader,
      choose: async () => {
        throw new Error('no draft here')
      },
      readFile: (asked, chat) => files.buildFile(asked, chat),
      takeTurn: () => (isFull ? { giveBack: () => {} } : null)
    },
    { build, ...(name && { name }) },
    'chat',
    new AbortController().signal
  )
async function attach(name: string, text: string, chat = 'chat'): Promise<string> {
  const kept = await attachments.keep(name, Buffer.from(text))
  if (!kept.ok) {
    throw new Error(kept.why)
  }
  const told = await attachments.told(chat, `olha @"${kept.path}"`, 'claude')
  return /attached-[0-9a-f]{8}/.exec(told ?? '')?.[0] ?? ''
}
const use = async (build: string, name?: string): Promise<void> => {
  expect(await desk.use(toUseIn(await ask(build, name))!)).toEqual({ ok: true })
}

beforeEach(async () => {
  root = await realpath(await mkdtemp(path.join(tmpdir(), 'poe2 troca á-')))
  const documents = path.join(root, 'João', 'OneDrive', 'Documentos')
  game = path.join(documents, 'My Games', 'Path of Exile 2', 'BuildPlanner')
  const userDataDir = path.join(root, 'data')
  await mkdir(game, { recursive: true })
  await mkdir(userDataDir)
  files = new GameFiles({
    userDataDir,
    person: { documents: [documents], homes: [], system: [], appData: userDataDir }
  })
  await files.setMode('game')
  store = new Poe2BuildStore({ userDataDir })
  desk = new UseBuildDesk({
    store,
    changed: () => {},
    along: { plays: async () => null, pieces: async () => {}, marks: async () => {} }
  })
  const kept = new AgentSessionAttachmentStore(path.join(root, 'agent-session-attachments'), {
    hasSession: () => true
  })
  attachments = new AttachmentDesk({ store: async () => kept, reader })
  setAttachments(attachments)
  isFull = false
})
afterEach(async () => {
  setAttachments(null)
  await rm(root, { recursive: true, force: true })
})

it('does not offer the build in use in the place of itself', async () => {
  await use(await attach('a.xml', xmlOf(40)))
  await expect(ask(await attach('a copy.xml', xmlOf(40)))).rejects.toThrow(/in use already/)
})

it('promises no marks to a file that is kept already with its own', async () => {
  const first = await attach('a.xml', xmlOf(40))
  await use(first)
  await use(await attach('b.xml', xmlOf(41)))
  const id = toUseIn(await ask(first))!
  expect(await desk.get(id)).toMatchObject({ state: 'waiting', isNewer: false })
  await desk.use(id)
  expect(await store.listKept()).toHaveLength(2)
})

it('says on an older card that the build is in use already, and does not use it again', async () => {
  await use(await attach('a.xml', xmlOf(40)), 'Build 40')
  const key = await attach('b.xml', xmlOf(41))
  const [older, newer] = [toUseIn(await ask(key))!, toUseIn(await ask(key))!]
  await desk.use(newer)
  expect(await desk.get(older)).toMatchObject({ state: 'used', before: null, isNewer: false })
  expect(await desk.use(older)).toEqual({ ok: true })
  await desk.goBack(newer)
  expect((await store.listKept()).find((one) => one.current)?.label).toBe('Build 40')
  const third = toUseIn(await ask(key))!
  await desk.use(third)
  // The one that was undone does not offer again what is on the screens.
  expect(await desk.get(newer)).toMatchObject({ state: 'used', before: null })
})

it('finds an attached file by its own name, only in the conversation it came in', async () => {
  await attach('Minha Build.xml', xmlOf(40))
  expect(toUseIn(await ask('minha build.xml'))).not.toBeNull()
  await attach('Outra.xml', xmlOf(41), 'another chat')
  await expect(ask('Outra.xml')).rejects.toThrow(/no such file/)
})

it.each([
  '..\\..\\data\\x.build',
  '\\\\server\\c$\\x.build',
  '//server/folder/x.build',
  '\\\\?\\C:\\x.build',
  'C:x.build',
  'file:///C:/x.build',
  'CON.build',
  'a.build:hidden.build'
])('does not go to "%s"', async (place) => {
  await expect(ask(place)).rejects.toThrow(/not allowed|no such/i)
})

it('follows no link out of the folder of the game', async () => {
  const outside = path.join(root, 'outside')
  await mkdir(outside)
  await writeFile(path.join(outside, 'x.xml'), xmlOf(40))
  await link(path.join(outside, 'x.xml'), path.join(game, 'second name.xml'))
  await symlink(outside, path.join(game, 'inside'), 'junction')
  await expect(ask(path.join(game, 'second name.xml'))).rejects.toThrow(/no such file/)
  await expect(ask(path.join(game, 'inside', 'x.xml'))).rejects.toThrow(/no such file/)
})
