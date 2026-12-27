import { DatabaseSync } from 'node:sqlite'
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  truncateSync,
  writeFileSync
} from 'node:fs'
import * as disk from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { openSavedData, type Decision, type Worry } from './open-saved-data'
import { copiesFolder, listCopies } from './safe-copies'
import { readSafeState, SAFE_FOLDER, saveSafeState } from './safe-state'

vi.mock('node:fs/promises', async (original) => {
  const real = await original<typeof disk>()
  return { ...real, readFile: vi.fn(real.readFile), rename: vi.fn(real.rename), rm: vi.fn(real.rm) }
})
const real = await vi.importActual<typeof disk>('node:fs/promises')

const SWAPS = 'poe2-build-swaps.json'
const PIECES = 'poe2-own-pieces.json'
const CHATS = 'agent-session-domain.db'
const WHOLE_BUILD = JSON.stringify({
  schemaVersion: 1,
  source: {},
  character: {},
  sets: { items: [], skills: [], trees: [] },
  savedFileStats: { kind: 'saved-in-file', calculatedNow: false },
  notes: { trust: 'untrusted-third-party' }
})
let folder: string
let clock = 0
const asked: Worry[] = []

const file = (name: string): string => path.join(folder, ...name.split('/'))
const put = (name: string, text: string): void => {
  mkdirSync(path.dirname(file(name)), { recursive: true })
  writeFileSync(file(name), text)
}
const read = (name: string): string => readFileSync(file(name), 'utf8')
const refuse = (code: string): Promise<never> =>
  Promise.reject(Object.assign(new Error(code), { code }))
const open = (version: string, ...answers: Decision[]): Promise<boolean> =>
  openSavedData({
    folder,
    version,
    ask: async (worry) => {
      asked.push(worry)
      return answers.shift() ?? 'close'
    },
    now: () => new Date(Date.UTC(2026, 11, 24, 10, 0, (clock += 1)))
  })

beforeEach(() => {
  folder = mkdtempSync(path.join(os.tmpdir(), 'poe2-lose-'))
  asked.length = 0
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  vi.mocked(disk.readFile).mockImplementation(real.readFile)
  vi.mocked(disk.rename).mockImplementation(real.rename)
  vi.mocked(disk.rm).mockImplementation(real.rm)
  vi.restoreAllMocks()
  rmSync(folder, { recursive: true, force: true })
})

it('keeps the only copy that has what did not open, however many versions come after', async () => {
  put(SWAPS, '["mine"]')
  put('poe2-copied-item.json', '{"on":true}')
  await open('0.4.1')
  put(SWAPS, '["mi')
  for (const version of ['0.4.2', '0.4.3', '0.4.4', '0.4.5', '0.4.6']) {
    expect(await open(version)).toBe(true)
  }
  const state = await readSafeState(folder)
  const copy = state.aside[0]?.copy ?? ''
  expect(await listCopies(folder)).toContain(copy)
  await saveSafeState(folder, { ...state, goBack: [{ file: SWAPS, copy }] })
  await open('0.4.6')
  expect(read(SWAPS)).toBe('["mine"]')
  // Once it is back, that copy is like any other.
  await open('0.4.7')
  expect(await listCopies(folder)).toHaveLength(3)
})

it('keeps the copy it just made when the clock of the PC went back', async () => {
  put(SWAPS, '["mine"]')
  for (const version of ['0.4.1', '0.4.2', '0.4.3']) {
    await open(version)
  }
  put(SWAPS, '["the newest"]')
  await openSavedData({
    folder,
    version: '0.4.4',
    ask: async () => 'close',
    now: () => new Date(Date.UTC(2020, 0, 1))
  })
  const kept = (await listCopies(folder)).map((name) =>
    readFileSync(path.join(copiesFolder(folder), name, SWAPS), 'utf8')
  )
  expect(kept).toContain('["the newest"]')
})

it('opens without a question when only an older copy will not go away', async () => {
  put(SWAPS, '[]')
  for (const version of ['0.4.1', '0.4.2', '0.4.3']) {
    await open(version)
  }
  const oldest = (await listCopies(folder)).at(-1)!
  vi.mocked(disk.rename).mockImplementation((from, to) =>
    String(from).endsWith(oldest) ? refuse('EPERM') : real.rename(from, to)
  )
  vi.mocked(disk.rm).mockImplementation((at, how) =>
    String(at).includes(oldest) ? refuse('EPERM') : real.rm(at, how)
  )
  expect(await open('0.4.4', 'again', 'again', 'close')).toBe(true)
  expect(asked).toEqual([])
  expect((await listCopies(folder)).map((name) => name.split('-from-')[1])).toEqual([
    '0.4.3',
    '0.4.2',
    '0.4.1',
    'before'
  ])
})

it('believes a database whose last pages are still beside it, as SQLite does', async () => {
  const db = new DatabaseSync(file(CHATS))
  db.exec(
    'PRAGMA journal_mode = WAL; PRAGMA wal_autocheckpoint = 0; CREATE TABLE said (words TEXT)'
  )
  db.exec('PRAGMA wal_checkpoint(TRUNCATE)')
  const before = statSync(file(CHATS)).size
  const add = db.prepare('INSERT INTO said VALUES (?)')
  db.exec('BEGIN')
  for (let row = 0; row < 200; row += 1) {
    add.run(`line ${row} ${'x'.repeat(500)}`)
  }
  db.exec('COMMIT')
  copyFileSync(file(`${CHATS}-wal`), file('wal'))
  db.exec('PRAGMA wal_checkpoint(TRUNCATE)')
  db.close()
  // The app died while the pages went into the file, the first of them before the last.
  copyFileSync(file('wal'), file(`${CHATS}-wal`))
  rmSync(file('wal'))
  truncateSync(file(CHATS), before)

  expect(await open('0.4.1')).toBe(true)
  expect((await readSafeState(folder)).aside).toEqual([])
  const again = new DatabaseSync(file(CHATS))
  expect(again.prepare('SELECT count(*) AS n FROM said').get()?.n).toBe(200)
  again.close()
})

it('says so when an older version wrote over what it had put aside for the newer', async () => {
  put(PIECES, '{"version":9}')
  await saveSafeState(folder, { version: '0.5.0', aside: [], goBack: [] })
  await open('0.4.1', 'open')
  const [aside] = (await readSafeState(folder)).aside
  // Read by the newer version, here one that knows the second form.
  put(`${SAFE_FOLDER}/${aside?.kept}`, '{"version":2,"of":"the newer"}')
  const [copied = ''] = await listCopies(folder)
  put(`${SAFE_FOLDER}/copies/${copied}/${PIECES}`, '{"version":2,"of":"the newer"}')
  await saveSafeState(folder, {
    ...(await readSafeState(folder)),
    aside: [{ ...aside!, isSeen: true }]
  })
  put(PIECES, '{"version":1,"of":"the older"}')

  await open('0.5.0')
  const state = await readSafeState(folder)
  expect(read(PIECES)).toBe('{"version":1,"of":"the older"}')
  expect(state.aside).toMatchObject([{ file: PIECES, isSeen: false, copy: copied }])
  await saveSafeState(folder, { ...state, goBack: [{ file: PIECES, copy: copied }] })
  await open('0.5.0')
  expect(read(PIECES)).toContain('the newer')
})

it('asks, and forgets nothing, while another program holds what it knows of the data', async () => {
  put(SWAPS, '["mi')
  await open('0.4.1')
  const known = await readSafeState(folder)
  expect(known.aside).toHaveLength(1)
  vi.mocked(disk.readFile).mockImplementation(((at: string, how: 'utf8') =>
    String(at).endsWith('state.json') ? refuse('EBUSY') : real.readFile(at, how)) as never)
  expect(await open('0.4.0', 'close')).toBe(false)
  vi.mocked(disk.readFile).mockImplementation(real.readFile)
  expect(asked).toEqual(['held'])
  expect(await readSafeState(folder)).toEqual(known)
}, 15_000)

it('copies files with very long names', async () => {
  const chat = `claude-profiles/a1/home/projects/${'C--Users-Somebody-'.repeat(9)}/${'s'.repeat(36)}/subagents/${'a'.repeat(40)}.jsonl`
  await disk.mkdir(path.toNamespacedPath(path.dirname(file(chat))), { recursive: true })
  await disk.writeFile(file(chat), 'words')
  put(SWAPS, '[]')
  expect(await open('0.4.1')).toBe(true)
  const [copied = ''] = await listCopies(folder)
  expect(existsSync(path.join(copiesFolder(folder), copied, ...chat.split('/')))).toBe(true)
  expect(readdirSync(copiesFolder(folder))).toHaveLength(1)
})

it('keeps the last whole one through openings that end before anything is written down', async () => {
  put(SWAPS, '["mine"]')
  put(PIECES, '{"version":1}')
  await open('0.4.1')
  put(SWAPS, '["mi')
  vi.mocked(disk.rename).mockImplementation((from, to) =>
    String(to).endsWith('state.json') ? refuse('EPERM') : real.rename(from, to)
  )
  for (let time = 0; time < 4; time += 1) {
    expect(await open('0.4.2', 'close')).toBe(false)
  }
  vi.mocked(disk.rename).mockImplementation(real.rename)
  expect(await open('0.4.2')).toBe(true)
  const copy = (await readSafeState(folder)).aside[0]?.copy
  expect(copy && read(`${SAFE_FOLDER}/copies/${copy}/${SWAPS}`)).toBe('["mine"]')
}, 30_000)

it('removes nothing, and opens, while the copies cannot be looked into', async () => {
  put(SWAPS, '["mine"]')
  for (const version of ['0.4.1', '0.4.2', '0.4.3']) {
    await open(version)
  }
  vi.mocked(disk.readFile).mockImplementation((from, how) =>
    String(from).includes('copies') ? refuse('EBUSY') : real.readFile(from, how)
  )
  expect(await open('0.4.4')).toBe(true)
  expect(asked).toEqual([])
  expect(await listCopies(folder)).toHaveLength(4)
})

it('brings back with the build its accepted swaps, its plan and what it follows', async () => {
  const build = 'poe2-build.json'
  const withIt = [SWAPS, 'poe2-build-plans.json', 'poe2-build-follow.json']
  put(build, WHOLE_BUILD)
  withIt.forEach((name) => put(name, name.includes('follow') ? '{"of":"mine"}' : '["mine"]'))
  await open('0.4.1')
  put(build, WHOLE_BUILD.slice(0, 40))
  await open('0.4.1')
  // Without a build the app itself takes these away, and another build has its own.
  withIt.forEach((name) => rmSync(file(name), { force: true }))
  put(SWAPS, '["of another"]')
  const state = await readSafeState(folder)
  expect(state.aside.map((one) => one.file)).toEqual([build])
  const copy = state.aside[0]?.copy ?? ''
  await saveSafeState(folder, { ...state, goBack: [{ file: build, copy }] })
  expect(await open('0.4.1')).toBe(true)
  expect(read(build)).toBe(WHOLE_BUILD)
  expect(read(SWAPS)).toBe('["mine"]')
  expect(read(withIt[1]!)).toBe('["mine"]')
  expect(read(withIt[2]!)).toBe('{"of":"mine"}')
})
