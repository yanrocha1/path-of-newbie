import {
  mkdirSync,
  mkdtempSync,
  realpathSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync
} from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { personFolders, TEST_PERSON_HOME } from './allowed-folders'
import { GameFiles } from './game-files'

let top: string
let real: string
let stand: string

function gameIn(home: string, filter: string): string {
  const folder = path.join(home, 'Documents', 'My Games', 'Path of Exile 2')
  mkdirSync(folder, { recursive: true })
  writeFileSync(path.join(folder, filter), 'Show')
  return folder
}

beforeEach(() => {
  top = realpathSync.native(mkdtempSync(path.join(os.tmpdir(), 'poe2-launch-')))
  real = path.join(top, 'Users', 'player')
  stand = path.join(top, 'test-home')
  gameIn(real, 'real.filter')
  gameIn(stand, 'stand-in.filter')
})
afterEach(() => rmSync(top, { recursive: true, force: true }))

/** As Electron answers in a test: the person's real folders, whatever USERPROFILE says. */
function person(env: NodeJS.ProcessEnv, isPackaged = false) {
  return personFolders({
    documents: path.join(real, 'Documents'),
    home: real,
    appData: path.join(top, 'data'),
    env: { USERPROFILE: path.join(top, 'made-up'), ...env },
    isPackaged
  })
}

async function open(env: NodeJS.ProcessEnv, isPackaged = false) {
  const files = new GameFiles({
    userDataDir: mkdtempSync(path.join(top, 'data-')),
    person: person(env, isPackaged)
  })
  await files.setMode('game')
  return { files, list: await files.run('list_files', {}, 'chat-1') }
}

it.each([
  ['opened by hand', {}, false],
  ['hidden', { POE2_PERSON_USERPROFILE: 'REAL', ORCA_BACKGROUND_LAUNCH: '1' }, false],
  ['with the stand-in AI', { POE2_PERSON_USERPROFILE: 'REAL', POE2_FAKE_AI_FOR_TESTS: '1' }, false],
  ['installed, with the stand-in AI', { POE2_FAKE_AI_FOR_TESTS: '1' }, true],
  ['with an empty test folder', { [TEST_PERSON_HOME]: '' }, true],
  ['with a test folder that is not a full path', { [TEST_PERSON_HOME]: 'here' }, false]
])('a test %s lists and reads nothing, also by choice', async (_how, env, isPackaged) => {
  const named = Object.fromEntries(
    Object.entries(env).map(([key, value]) => [key, value === 'REAL' ? real : value])
  )
  const { files, list } = await open(named, isPackaged)
  expect(list.ok).toBe(false)
  expect((await files.state()).gameFolders).toEqual([])
  expect(person(named, isPackaged).documents).toEqual([])
  for (const folder of [path.join(real, 'Documents', 'My Games'), stand]) {
    expect(await files.addFolder(folder)).toEqual({ ok: false, reason: 'not-found' })
  }
})

it('a test with its own folder sees that one and never the real one', async () => {
  const { files, list } = await open({ [TEST_PERSON_HOME]: stand, OneDrive: real })
  expect(list.text).toContain('stand-in.filter')
  expect(list.text).not.toContain('real.filter')
  const realGame = path.join(real, 'Documents', 'My Games', 'Path of Exile 2')
  expect(await files.addFolder(realGame)).toEqual({ ok: false, reason: 'not-found' })
  symlinkSync(realGame, path.join(stand, 'shortcut'), 'junction')
  expect(await files.addFolder(path.join(stand, 'shortcut'))).toEqual({
    ok: false,
    reason: 'not-found'
  })
})

it('a test cannot name the real folder, one above it or one in its Documents', async () => {
  for (const home of [real, path.dirname(real), path.join(real, 'Documents', 'My Games')]) {
    const { files, list } = await open({ [TEST_PERSON_HOME]: home })
    expect([home, list.ok, (await files.state()).gameFolders]).toEqual([home, false, []])
  }
})

it('a test folder that is a link to another place is refused, also if it becomes one', async () => {
  const link = path.join(top, 'link-home')
  symlinkSync(stand, link, 'junction')
  symlinkSync(top, path.join(top, 'link-above'), 'junction')
  for (const home of [link, path.join(top, 'link-above', 'test-home'), path.join(top, 'none')]) {
    const { files, list } = await open({ [TEST_PERSON_HOME]: home })
    expect([home, list.ok, (await files.state()).gameFolders]).toEqual([home, false, []])
    expect(person({ [TEST_PERSON_HOME]: home }).documents).toEqual([])
  }
  const { files } = await open({ [TEST_PERSON_HOME]: stand })
  renameSync(stand, `${stand}-old`)
  symlinkSync(real, stand, 'junction')
  expect(await files.run('list_files', {}, 'chat-1')).toMatchObject({ ok: false })
})

it('the installed app and abrir.ps1 still find the game', async () => {
  expect((await open({}, true)).list.text).toContain('real.filter')
  expect((await open({ POE2_PERSON_USERPROFILE: real })).list.text).toContain('real.filter')
})
