import { DatabaseSync } from 'node:sqlite'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  truncateSync,
  writeFileSync
} from 'node:fs'
import * as disk from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { parsePob2Xml } from '../build/pob-parser'
import { eraseFromCopies, forgetInCopies } from './erase-from-copies'
import { openSavedData, type Decision, type Worry } from './open-saved-data'
import { copiesFolder, listCopies } from './safe-copies'
import { readSafeState, SAFE_FOLDER, saveSafeState } from './safe-state'

vi.mock('node:fs/promises', async (original) => {
  const real = await original<typeof disk>()
  return { ...real, copyFile: vi.fn(real.copyFile), rename: vi.fn(real.rename) }
})
const real = await vi.importActual<typeof disk>('node:fs/promises')

let folder: string
let clock = 0
const asked: Worry[] = []

const file = (name: string): string => path.join(folder, ...name.split('/'))
const put = (name: string, text: string): void => {
  mkdirSync(path.dirname(file(name)), { recursive: true })
  writeFileSync(file(name), text)
}
const read = (name: string): string => readFileSync(file(name), 'utf8')
const BROUGHT = '1766570000000-0b8f3a52-6c1d-4e7a-9f20-5d3c1b2a4e6f.json'
const CHOICES = 'floating-workspace/app-preferences.json'
const ACCOUNTS = 'profiles/local-default/profile-state.db'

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

function database(name: string, rows: number): void {
  mkdirSync(path.dirname(file(name)), { recursive: true })
  const db = new DatabaseSync(file(name))
  db.exec('CREATE TABLE said (words TEXT)')
  db.exec('BEGIN')
  const add = db.prepare('INSERT INTO said VALUES (?)')
  for (let row = 0; row < rows; row += 1) {
    add.run(`line ${row} ${'x'.repeat(500)}`)
  }
  db.exec('COMMIT')
  db.close()
}
function rowsOf(name: string): number {
  const db = new DatabaseSync(file(name), { readOnly: true })
  try {
    return Number(db.prepare('SELECT count(*) AS n FROM said').get()?.n)
  } finally {
    db.close()
  }
}

beforeEach(() => {
  // As in a person's OneDrive.
  folder = path.join(mkdtempSync(path.join(os.tmpdir(), 'poe2-saved-')), 'João — Área', 'OneDrive')
  mkdirSync(folder, { recursive: true })
  asked.length = 0
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.mocked(disk.copyFile).mockImplementation(real.copyFile)
  vi.mocked(disk.rename).mockImplementation(real.rename)
})
afterEach(() => {
  vi.restoreAllMocks()
  rmSync(path.resolve(folder, '..', '..'), { recursive: true, force: true })
})

describe('the copy before a new version', () => {
  it('has everything of the person, no login and nothing of the browser', async () => {
    put('poe2-copied-item.json', '{"on":true}')
    put(CHOICES, '{"nickname":"Pessoa"}')
    database('agent-session-domain.db', 3)
    put('poe2-game-pictures.json', '{"on":false}')
    put(`poe2-brought-builds/${BROUGHT}`, '{}')
    put('game-pictures/a.picture', 'cache')
    put('claude-profiles/a1/profile.json', '{}')
    put('claude-profiles/a1/home/projects/p/chat.jsonl', 'words')
    const secret = [
      'claude-profiles/a1/home/.credentials.json',
      'claude-profiles/a1/home/.claude.json',
      'codex-accounts/b2/home/auth.json',
      'ai-home/.local/share/opencode/auth.json',
      'antigravity-accounts/c/oauth.json'
    ]
    secret.forEach((name) => put(name, 'SECRET'))
    put('Cache/data', 'cache')
    put('Local Storage/leveldb/1.log', 'cache')
    vi.mocked(disk.copyFile).mockClear()

    expect(await open('0.4.1')).toBe(true)

    const [name = ''] = await listCopies(folder)
    expect(name).toMatch(/-from-before$/)
    const copied = readdirSync(path.join(copiesFolder(folder), name), {
      recursive: true,
      withFileTypes: true
    })
      .filter((entry) => entry.isFile())
      .map((entry) => entry.name)
    expect(copied.toSorted()).toEqual([
      BROUGHT,
      'agent-session-domain.db',
      'app-preferences.json',
      'chat.jsonl',
      'poe2-copied-item.json',
      'poe2-game-pictures.json',
      'profile.json'
    ])
    const touched = vi.mocked(disk.copyFile).mock.calls.map(([from]) => String(from))
    expect(touched.filter((from) => /auth|credential|\.claude\.json/.test(from))).toEqual([])
  })

  it('has every kept build, with what is only its own, and each choice of the person', async () => {
    const other = 'poe2-builds/7d1f0a52-3c1e-4a53-9d0a-2f6f6f3f1b11'
    const files = [
      'poe2-build.json',
      'poe2-builds.json',
      `${other}/poe2-build.json`,
      `${other}/poe2-build-swaps.json`,
      `${other}/poe2-build-plans.json`,
      `${other}/poe2-build-follow.json`,
      'poe2-copied-item.json',
      'poe2-trade-site.json',
      'poe2-live-off.json',
      'poe2-windows.json'
    ]
    files.forEach((name) => put(name, '{"on":false}'))
    expect(await open('0.4.2')).toBe(true)
    const [name = ''] = await listCopies(folder)
    expect(files.filter((one) => !existsSync(path.join(copiesFolder(folder), name, one)))).toEqual(
      []
    )
  })

  it('is made once for each version, and the three newest stay', async () => {
    put('poe2-copied-item.json', '{"on":true}')
    put(`${SAFE_FOLDER}/copies/of the person/note.txt`, 'mine')
    for (const version of ['0.4.1', '0.4.1', '0.4.2', '0.5.0', '0.6.0', '0.10.0']) {
      expect(await open(version)).toBe(true)
    }
    expect((await listCopies(folder)).map((name) => name.split('-from-')[1])).toEqual([
      '0.6.0',
      '0.5.0',
      '0.4.2'
    ])
    expect(read(`${SAFE_FOLDER}/copies/of the person/note.txt`)).toBe('mine')
    expect(asked).toEqual([])
  })

  it('is not made for who opens the app for the first time', async () => {
    expect(await open('0.4.1')).toBe(true)
    expect(await listCopies(folder)).toEqual([])
    expect((await readSafeState(folder)).version).toBe('0.4.1')
  })

  it('begins again after a stop in the middle', async () => {
    put('poe2-copied-item.json', '{"on":true}')
    put(`${SAFE_FOLDER}/copies/20261224-090000-000-from-0.3.0.half/poe2-copied-item.json`, '{"o')
    expect(await open('0.4.1')).toBe(true)
    expect(readdirSync(copiesFolder(folder))).toEqual(await listCopies(folder))
    expect(await listCopies(folder)).toHaveLength(1)
  })
})

describe('a disk that says no', () => {
  const fails = (code: string, times: number): void => {
    for (let time = 0; time < times; time += 1) {
      vi.mocked(disk.copyFile).mockRejectedValueOnce(Object.assign(new Error(code), { code }))
    }
  }

  it('full: opens nothing, asks, keeps the older copies and leaves no half', async () => {
    put('poe2-copied-item.json', '{"on":true}')
    await open('0.4.1')
    const before = await listCopies(folder)
    fails('ENOSPC', 1)
    expect(await open('0.4.2', 'close')).toBe(false)
    expect(asked).toEqual(['no-room'])
    expect(readdirSync(copiesFolder(folder))).toEqual(before)
    expect((await readSafeState(folder)).version).toBe('0.4.1')
    fails('ENOSPC', 1)
    expect(await open('0.4.2', 'again')).toBe(true)
    expect(await listCopies(folder)).toHaveLength(2)
  })

  it('held for a moment: waits, and asks nothing', async () => {
    put('poe2-copied-item.json', '{"on":true}')
    fails('EBUSY', 2)
    expect(await open('0.4.1')).toBe(true)
    expect(asked).toEqual([])
    expect(await listCopies(folder)).toHaveLength(1)
  })

  it('opened without the copy, still writes over nothing that did not open', async () => {
    put('poe2-build.json', '{"cut')
    fails('ENOSPC', 1)
    expect(await open('0.4.1', 'open')).toBe(true)
    const [aside] = (await readSafeState(folder)).aside
    expect(read(`${SAFE_FOLDER}/${aside?.kept}`)).toBe('{"cut')
  })
})

describe('what does not open', () => {
  it('never turns on again what the person turned off', async () => {
    const choices = ['poe2-copied-item.json', 'poe2-trade-site.json', 'poe2-live-off.json']
    choices.forEach((name) => put(name, '{"o'))
    expect(await open('0.4.2')).toBe(true)
    // Gone, each would be as in the first opening: on.
    expect(choices.filter((name) => !existsSync(file(name)))).toEqual([])
    expect((await readSafeState(folder)).aside).toEqual([])
  })

  it('is put aside as it was, with the way back, and the others stay', async () => {
    put('poe2-build-swaps.json', '[]')
    put('poe2-copied-item.json', '{"on":true}')
    await open('0.4.1')
    put('poe2-build-swaps.json', '\0\0\0\0')
    expect(await open('0.4.1')).toBe(true)

    const state = await readSafeState(folder)
    expect(state.aside).toMatchObject([{ file: 'poe2-build-swaps.json', isBack: false }])
    expect(state.aside[0]?.copy).toBe((await listCopies(folder))[0])
    expect(read(`${SAFE_FOLDER}/${state.aside[0]?.kept}`)).toBe('\0\0\0\0')
    expect(existsSync(file('poe2-build-swaps.json'))).toBe(false)
    expect(read('poe2-copied-item.json')).toBe('{"on":true}')

    put('poe2-build-swaps.json', '[{"made":"meanwhile"}]')
    await saveSafeState(folder, {
      ...state,
      goBack: [{ file: 'poe2-build-swaps.json', copy: state.aside[0]?.copy ?? '' }]
    })
    expect(await open('0.4.1')).toBe(true)
    expect(read('poe2-build-swaps.json')).toBe('[]')
    expect(await readSafeState(folder)).toMatchObject({ aside: [], goBack: [] })
  })

  it('brings one of the kept builds back with its own files, and leaves the others as they are', async () => {
    const id = 'poe2-builds/0a1b2c3d-0a1b-4a1b-8a1b-0a1b2c3d4e5f'
    const swaps = 'poe2-build-swaps.json'
    const index = '{"version":1,"current":"first","builds":{}}'
    const xml = '<PathOfBuilding2><Build level="4" className="Witch"/></PathOfBuilding2>'
    const source = { kind: 'code', importedAt: '2026-01-01T00:00:00.000Z' } as const
    const build = JSON.stringify(parsePob2Xml(xml, source))
    put('poe2-builds.json', index)
    put(swaps, '["of the first"]')
    put(`${id}/poe2-build.json`, build)
    put(`${id}/${swaps}`, '["of its own"]')
    await open('0.4.1')
    const [copy = ''] = await listCopies(folder)
    expect(existsSync(path.join(copiesFolder(folder), copy, id, 'poe2-build.json'))).toBe(true)

    put(swaps, '["later, of the first"]')
    put(`${id}/${swaps}`, '["of a newer version"]')
    put(`${id}/poe2-build.json`, '{"cut')
    await open('0.4.1')
    const { aside, ...state } = await readSafeState(folder)
    expect(aside).toMatchObject([{ file: `${id}/poe2-build.json` }])
    const goBack = [{ file: `${id}/poe2-build.json`, copy: aside[0]?.copy ?? '' }]
    await saveSafeState(folder, { ...state, aside, goBack })
    await open('0.4.1')
    expect(read(`${id}/poe2-build.json`)).toBe(build)
    expect(read(`${id}/${swaps}`)).toBe('["of its own"]')
    expect(read(swaps)).toBe('["later, of the first"]')
    expect(read('poe2-builds.json')).toBe(index)
  })

  it('leaves the damaged choices for the window, which knows what was forgotten', async () => {
    put(CHOICES, '{"nickname":')
    await open('0.4.1')
    expect(read(CHOICES)).toBe('{"nickname":')
    const [aside] = (await readSafeState(folder)).aside
    expect(read(`${SAFE_FOLDER}/${aside?.kept}`)).toBe('{"nickname":')
  })

  it('finds conversations cut from the end, and brings back those of the copy', async () => {
    database('agent-session-domain.db', 100)
    await open('0.4.1')
    truncateSync(file('agent-session-domain.db'), 8192)
    put('agent-session-domain.db-wal', 'of the damaged one')
    await open('0.4.1')
    const { aside, ...state } = await readSafeState(folder)
    expect(aside).toMatchObject([{ file: 'agent-session-domain.db' }])
    expect(existsSync(file('agent-session-domain.db-wal'))).toBe(false)
    const copy = aside[0]?.copy ?? ''
    await saveSafeState(folder, {
      ...state,
      aside,
      goBack: [{ file: 'agent-session-domain.db', copy }]
    })
    await open('0.4.1')
    expect(rowsOf('agent-session-domain.db')).toBe(100)
  })

  it('brings the accounts back by itself: the app does not open without them', async () => {
    database(ACCOUNTS, 20)
    put(`${ACCOUNTS}.authority`, 'sqlite\n')
    await open('0.4.1')
    writeFileSync(file(ACCOUNTS), '')
    expect(await open('0.4.1')).toBe(true)
    expect(rowsOf(ACCOUNTS)).toBe(20)
    expect((await readSafeState(folder)).aside).toMatchObject([{ file: ACCOUNTS, isBack: true }])
  })

  it.each([
    ['older', Date.UTC(2026, 11, 20), 20],
    ['newer', Date.UTC(2027, 0, 20), 30]
  ])('takes the newest: a backup of Orca %s than the copy', async (_, time, rows) => {
    database(ACCOUNTS, 20)
    put(`${ACCOUNTS}.authority`, 'sqlite\n')
    database(`${ACCOUNTS}.backup.${time}-82109c4d-f0a0-4621-81f1-0da81e1a651b.db`, 30)
    await open('0.4.1')
    writeFileSync(file(ACCOUNTS), 'damaged')
    expect(await open('0.4.1')).toBe(true)
    expect(rowsOf(ACCOUNTS)).toBe(rows)
  })
  it('with no copy of the accounts, lets the app begin anew and keeps all there was', async () => {
    put(ACCOUNTS, 'nothing like it')
    put(`${ACCOUNTS}.authority`, 'sqlite\n')
    expect(await open('0.4.1')).toBe(true)
    expect(existsSync(file(ACCOUNTS))).toBe(false)
    expect(existsSync(file(`${ACCOUNTS}.authority`))).toBe(false)
    expect((await readSafeState(folder)).aside).toMatchObject([{ isBack: false }])
  })

  it('a stop at any rename loses nothing, and the next opening finishes', async () => {
    database(ACCOUNTS, 20)
    put('poe2-build-swaps.json', '[]')
    await open('0.4.1')
    for (let stop = 0; stop < 12; stop += 1) {
      writeFileSync(file(ACCOUNTS), 'damaged')
      put('poe2-build-swaps.json', 'damaged')
      let left = stop
      vi.mocked(disk.rename).mockImplementation(async (from, to) => {
        if (left === 0) {
          throw Object.assign(new Error('the power went out'), { code: 'EIO' })
        }
        left -= 1
        return real.rename(from, to)
      })
      await open('0.4.1', 'close')
      vi.mocked(disk.rename).mockImplementation(real.rename)
      expect(await open('0.4.1')).toBe(true)
      expect(rowsOf(ACCOUNTS)).toBe(20)
      const swaps = (await readSafeState(folder)).aside.find(({ file: one }) => /swaps/.test(one))
      expect(read(`${SAFE_FOLDER}/${swaps?.kept}`)).toBe('damaged')
    }
  })
})

describe('an older version over newer data', () => {
  it('says so first, and touches nothing when the person closes it', async () => {
    put('poe2-own-pieces.json', '{"version":9}')
    await open('0.5.0', 'close')
    await saveSafeState(folder, { version: '0.5.0', aside: [], goBack: [] })
    put('poe2-own-pieces.json', '{"version":9}')
    const before = await listCopies(folder)
    expect(await open('0.4.1', 'close')).toBe(false)
    expect(asked).toEqual(['newer-data'])
    expect(read('poe2-own-pieces.json')).toBe('{"version":9}')
    expect(await listCopies(folder)).toEqual(before)
  })

  it('opened anyway, keeps what it cannot read for the version that can', async () => {
    put('poe2-own-pieces.json', '{"version":9}')
    await saveSafeState(folder, { version: '0.5.0', aside: [], goBack: [] })
    expect(await open('0.4.1', 'open')).toBe(true)
    expect(await listCopies(folder)).toHaveLength(1)
    const [aside] = (await readSafeState(folder)).aside
    expect(aside).toMatchObject({ isNewer: true, file: 'poe2-own-pieces.json' })
    // The newer version is one that reads it.
    put(`${SAFE_FOLDER}/${aside?.kept}`, '{"version":2}')
    expect(await open('0.5.0')).toBe(true)
    expect(read('poe2-own-pieces.json')).toBe('{"version":2}')
    expect((await readSafeState(folder)).aside).toEqual([])
  })
})

it('what the person erases leaves the copies too', async () => {
  const [offered, mine] = ['offered', 'mine'].map((name) => `poe2-paths/${name}/poe2-path.json`)
  put(offered!, '{"name":"From a talk","kept":false}')
  put(mine!, '{"name":"My way","kept":true}')
  put(CHOICES, '{"aboutMe":"words"}')
  put('poe2-live.json', '{"version":1}')
  put('poe2-build-swaps.json', '[]')
  await open('0.4.1')
  await forgetInCopies(folder)
  await eraseFromCopies(folder, ['poe2-live.json'])
  const [name = ''] = await listCopies(folder)
  const kept = path.join(copiesFolder(folder), name)
  expect(existsSync(path.join(kept, ...CHOICES.split('/')))).toBe(false)
  expect(existsSync(path.join(kept, 'poe2-live.json'))).toBe(false)
  expect(existsSync(path.join(kept, 'poe2-build-swaps.json'))).toBe(true)
  expect(existsSync(path.join(kept, ...offered!.split('/')))).toBe(false)
  expect(existsSync(path.join(kept, ...mine!.split('/')))).toBe(true)
})
