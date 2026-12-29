import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { VersionState } from '../../../shared/poe2/app-version'
import { createInstallerShelf } from './installer-shelf'
import { createUpdateDesk, type UpdateDesk } from './update-desk'
import { createVersionDesk, FIRST_LOOK_MS, NEXT_LOOK_MS, type VersionDesk } from './version-desk'
import { readVersionMemory, saveVersionMemory, type VersionMemory } from './version-memory'

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR
const LINK = 'https://drive.google.com/file/d/abc/view'
const INSTALLER = 'a pretend installer'
const file = (version: string | null, more: object = {}): string =>
  JSON.stringify({
    schema: 1,
    version,
    link: version && LINK,
    sha256: createHash('sha256').update(INSTALLER).digest('hex'),
    size: INSTALLER.length,
    notes: { 'pt-BR': ['Uma coisa.'], en: ['One thing.'] },
    ...more
  })

let kept: VersionMemory
let online: string | null
let playing: boolean | null
let told: VersionState[]
const fetchFile = vi.fn(async (_signal: AbortSignal): Promise<string> => {
  if (online === null) {
    throw new Error('no internet')
  }
  return online
})
const open = vi.fn(async (_link: string) => {})
let desk: VersionDesk
/** Of a copy that downloads nothing: it touches no disk, so these tests need no real time. */
const NO_UPDATES: UpdateDesk = {
  step: () => ({ kind: 'idle' }),
  listen: () => {},
  canGet: () => false,
  aim: async () => {},
  gameIs: () => {},
  start: () => {},
  cancel: async () => {},
  install: () => {}
}

function begin(more: object = {}): VersionDesk {
  desk?.stop()
  desk = createVersionDesk({
    current: '0.4.0',
    fetchFile,
    remember: async () => kept,
    save: async (memory) => {
      kept = memory
    },
    isGameOpen: async () => playing,
    open,
    updates: NO_UPDATES,
    changed: (state) => told.push(state),
    ...more
  })
  desk.start()
  return desk
}
const pass = (ms: number): Promise<unknown> => vi.advanceTimersByTimeAsync(ms)

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-25T10:00:00') })
  kept = { on: true, askedAt: null, found: null, told: null }
  online = file('0.4.1')
  playing = false
  told = []
  vi.clearAllMocks()
})
afterEach(() => {
  desk.stop()
  vi.useRealTimers()
})

it('looks a little after opening, and then every hour while it is open', async () => {
  begin()
  await pass(FIRST_LOOK_MS - 1)
  expect(fetchFile).not.toHaveBeenCalled()
  await pass(1)
  expect(fetchFile).toHaveBeenCalledOnce()
  expect(await desk.get()).toMatchObject({ offer: { version: '0.4.1' }, notice: true })
  await pass(HOUR - 1)
  expect(fetchFile).toHaveBeenCalledOnce()
  await pass(1 + NEXT_LOOK_MS)
  expect(fetchFile).toHaveBeenCalledTimes(2)
  await pass(HOUR + NEXT_LOOK_MS)
  expect(fetchFile).toHaveBeenCalledTimes(3)
})

it('looks at each opening, but not again within ten minutes', async () => {
  begin()
  await pass(FIRST_LOOK_MS)
  begin()
  await pass(10 * MINUTE)
  // Opened too soon after the last question, it waits for the hour of that one.
  expect(fetchFile).toHaveBeenCalledOnce()
  begin()
  await pass(FIRST_LOOK_MS)
  expect(fetchFile).toHaveBeenCalledTimes(2)
})

it('keeps quiet when it fails, and tries again only in the next hour', async () => {
  online = null
  begin()
  await pass(HOUR)
  expect(fetchFile).toHaveBeenCalledOnce()
  expect(told).toEqual([])
  online = '<html>'
  await pass(2 * NEXT_LOOK_MS)
  expect(fetchFile).toHaveBeenCalledTimes(2)
  expect(await desk.get()).toMatchObject({ offer: null, notice: false })
})

it('asks one question at a time', async () => {
  let give = (_text: string): void => {}
  fetchFile.mockImplementationOnce(() => new Promise((done) => (give = done)))
  begin()
  await pass(FIRST_LOOK_MS)
  const asked = desk.askNow()
  await pass(3 * HOUR)
  expect(fetchFile).toHaveBeenCalledOnce()
  give(file('0.4.1'))
  expect(await asked).toBe('new')
})

it('asks again when the clock of the PC went back', async () => {
  kept = { ...kept, askedAt: Date.now() + 400 * DAY }
  begin()
  await pass(FIRST_LOOK_MS)
  expect(fetchFile).toHaveBeenCalledOnce()
})

it('tells only of a later version, and takes it back when it is withdrawn', async () => {
  for (const version of ['0.4.0', '0.3.1', null]) {
    kept = { ...kept, askedAt: null }
    online = file(version)
    begin()
    await pass(FIRST_LOOK_MS)
    expect((await desk.get()).offer).toBeNull()
  }
  online = file('0.4.1')
  expect(await desk.askNow()).toBe('new')
  online = file(null)
  expect(await desk.askNow()).toBe('same')
  expect((await desk.get()).offer).toBeNull()
})

it('forgets what was found once that version is the one installed', async () => {
  kept = { ...kept, askedAt: Date.now(), found: file('0.4.1') }
  expect((await begin().get()).offer).not.toBeNull()
  expect((await begin({ current: '0.4.1' }).get()).offer).toBeNull()
})

it('waits while the game is open, and tells after it closes', async () => {
  playing = true
  begin()
  await pass(FIRST_LOOK_MS)
  expect(await desk.get()).toMatchObject({ offer: { version: '0.4.1' }, notice: false })
  playing = false
  await pass(NEXT_LOOK_MS)
  expect(told.at(-1)).toMatchObject({ notice: true })
  playing = true
  await pass(NEXT_LOOK_MS)
  expect(told.at(-1)).toMatchObject({ notice: false })
})

it('tells each version once', async () => {
  begin()
  await pass(FIRST_LOOK_MS)
  await desk.dismiss()
  expect(await desk.get()).toMatchObject({ offer: { version: '0.4.1' }, notice: false })
  begin()
  await pass(2 * DAY)
  expect((await desk.get()).notice).toBe(false)
  online = file('0.4.2')
  await pass(DAY)
  expect(await desk.get()).toMatchObject({ offer: { version: '0.4.2' }, notice: true })
})

it('looks by itself no more once turned off, and still when the person asks', async () => {
  begin()
  expect(await desk.setOn(false)).toMatchObject({ on: false })
  await pass(3 * DAY)
  expect(fetchFile).not.toHaveBeenCalled()
  expect(kept.on).toBe(false)
  expect(await desk.askNow()).toBe('new')
  // The answer is on the screen where they asked, so no notice repeats it.
  await desk.setOn(true)
  await pass(NEXT_LOOK_MS)
  expect(await desk.get()).toMatchObject({ offer: { version: '0.4.1' }, notice: false })
})

it('drops an answer that comes after it was turned off', async () => {
  let give = (_text: string): void => {}
  fetchFile.mockImplementationOnce(() => new Promise((done) => (give = done)))
  begin()
  await pass(FIRST_LOOK_MS)
  await desk.setOn(false)
  give(file('0.4.1'))
  await pass(0)
  expect(kept.found).toBeNull()
})

it('opens the checked address and nothing else, and then says what to do', async () => {
  begin()
  expect(await desk.download()).toBe(false)
  expect(open).not.toHaveBeenCalled()
  await pass(FIRST_LOOK_MS)
  open.mockRejectedValueOnce(new Error('no browser'))
  expect(await desk.download()).toBe(false)
  expect((await desk.get()).opened).toBe(false)
  expect(await desk.download()).toBe(true)
  expect(open).toHaveBeenLastCalledWith(LINK)
  // The game may be opened meanwhile: the person is still in the middle of it.
  playing = true
  await pass(NEXT_LOOK_MS)
  expect(await desk.get()).toMatchObject({ opened: true, notice: true })
  await desk.dismiss()
  expect((await desk.get()).notice).toBe(false)
})

it('asks nobody in a copy without an address', async () => {
  begin({ fetchFile: null })
  await pass(DAY)
  expect(kept.askedAt).toBeNull()
  expect(await desk.askNow()).toBe('failed')
})

it('says whether the picked file is the published one, and only reads it', async () => {
  vi.useRealTimers()
  const folder = await mkdtemp(path.join(tmpdir(), 'poe2-version-'))
  try {
    const write = async (name: string, text: string): Promise<string> => {
      const at = path.join(folder, name)
      await writeFile(at, text)
      return at
    }
    const right = await write('right.exe', INSTALLER)
    const changed = await write('changed.exe', INSTALLER.toUpperCase())
    const short = await write('short.exe', 'x')
    begin()
    const pick = (at: string | null) => desk.checkFile(async () => at)
    expect(await pick(right)).toBe('unreadable')
    await desk.askNow()
    expect(await pick(right)).toBe('right')
    expect(await pick(changed)).toBe('wrong')
    expect(await pick(short)).toBe('wrong')
    expect(await pick(path.join(folder, 'gone.exe'))).toBe('unreadable')
    expect(await pick(null)).toBe('cancelled')
    expect(await readFile(right, 'utf8')).toBe(INSTALLER)

    const memory = { on: false, askedAt: 5, found: file('0.4.1'), told: '0.4.1' }
    await saveVersionMemory(folder, memory)
    expect(await readVersionMemory(folder)).toEqual(memory)
    await writeFile(path.join(folder, 'poe2-new-version.json'), '{"on":1,"askedAt":"x"')
    expect(await readVersionMemory(folder)).toEqual({
      on: true,
      askedAt: null,
      found: null,
      told: null
    })
  } finally {
    await rm(folder, { recursive: true, force: true })
  }
})

it('takes the notice off the screen when the version is withdrawn while the app is open', async () => {
  begin()
  await pass(FIRST_LOOK_MS)
  expect(told.at(-1)).toMatchObject({ notice: true })
  online = file(null)
  await pass(DAY + NEXT_LOOK_MS)
  expect(told.at(-1)).toMatchObject({ offer: null, notice: false })
})

it('does not ask by itself when turning it on could not be kept', async () => {
  kept = { ...kept, on: false }
  begin({
    save: async () => {
      throw new Error('disk')
    }
  })
  await expect(desk.setOn(true)).rejects.toThrow('disk')
  expect(await desk.get()).toMatchObject({ on: false })
  await pass(FIRST_LOOK_MS)
  expect(fetchFile).not.toHaveBeenCalled()
})

it('asks nobody by itself while what the person chose cannot be read', async () => {
  const folder = await mkdtemp(path.join(tmpdir(), 'poe2-version-locked-'))
  try {
    expect(await readVersionMemory(folder)).toMatchObject({ on: true })
    // Something is there and does not open, as with a file another program holds.
    await mkdir(path.join(folder, 'poe2-new-version.json'))
    expect(await readVersionMemory(folder)).toMatchObject({ on: false })
  } finally {
    await rm(folder, { recursive: true, force: true })
  }
})

describe('the update done by the app', () => {
  const GITHUB = 'https://github.com/someone/app/releases/download/v0.4.1/Setup.exe'
  let folder: string
  let bring: (path: string) => Promise<void>
  const opened = vi.fn(async (_path: string) => {})
  const updating = (more: object = {}): VersionDesk =>
    begin({
      updates: createUpdateDesk({
        shelf: createInstallerShelf(() => folder),
        fetchInstaller: (_release, at) => bring(at),
        isGameOpen: async () => playing,
        open: opened
      }),
      ...more
    })
  const until = (step: object): Promise<void> =>
    vi.waitFor(async () => expect((await desk.get()).update).toMatchObject(step))

  beforeEach(async () => {
    vi.useRealTimers()
    folder = await mkdtemp(path.join(tmpdir(), 'poe2-version-update-'))
    bring = (at) => writeFile(at, INSTALLER)
    kept = { ...kept, askedAt: Date.now(), found: file('0.4.1', { link: GITHUB }) }
    playing = null
  })
  afterEach(async () => {
    desk.stop()
    await rm(folder, { recursive: true, force: true })
  })

  it('is offered for GitHub Releases with a size and a sha256, and not for the rest', async () => {
    expect((await updating().get()).offer).toMatchObject({ canGet: true, canCheck: true })
    for (const more of [
      { link: LINK },
      { link: 'https://github.com/someone/app/archive/main.zip' },
      { link: 'https://objects.githubusercontent.com/x' },
      { link: GITHUB, sha256: null },
      { link: GITHUB, size: null },
      { link: GITHUB, size: 2 * 1024 ** 3 }
    ]) {
      kept = { ...kept, found: file('0.4.1', more) }
      expect((await updating().get()).offer).toMatchObject({ canGet: false })
      await desk.step('get')
      expect((await desk.get()).update).toEqual({ kind: 'idle' })
    }
    // Neither this version nor an older one.
    kept = { ...kept, found: file('0.4.1', { link: GITHUB }) }
    expect((await updating({ current: '0.4.1' }).get()).offer).toBeNull()
    await desk.step('get')
    expect((await desk.get()).update).toEqual({ kind: 'idle' })
  })

  it('stays on the screen while it is under way, with the game open too', async () => {
    updating()
    expect(await desk.get()).toMatchObject({ notice: false, update: { kind: 'idle' } })
    let come = (): void => {}
    bring = (at) =>
      new Promise((done) => {
        come = () => void writeFile(at, INSTALLER).then(done)
      })
    playing = true
    await desk.step('get')
    expect(await desk.get()).toMatchObject({
      notice: true,
      update: { kind: 'downloading', percent: 0 }
    })
    await vi.waitFor(() => {
      come()
      expect(told.at(-1)).toMatchObject({
        notice: true,
        update: { kind: 'ready', isPlaying: true }
      })
    })
    await desk.step('install')
    await until({ kind: 'ready', isPlaying: true })
    expect(opened).not.toHaveBeenCalled()
    playing = false
    await desk.step('install')
    await vi.waitFor(() => expect(opened).toHaveBeenCalledOnce())
  })

  it('closed with the file here, comes back in the next opening, and not before', async () => {
    updating()
    await desk.step('get')
    await until({ kind: 'ready' })
    await desk.dismiss()
    expect((await desk.get()).notice).toBe(false)
    expect(kept.told).toBeNull()
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    updating()
    expect((await desk.get()).update).toMatchObject({ kind: 'ready' })
    await pass(FIRST_LOOK_MS)
    vi.useRealTimers()
    await vi.waitFor(async () => expect((await desk.get()).notice).toBe(true))
  })

  it('begun after the notice was closed, still tells how it ends, in the next opening too', async () => {
    kept = { ...kept, told: '0.4.1' }
    updating()
    expect((await desk.get()).notice).toBe(false)
    await desk.step('get')
    await until({ kind: 'ready' })
    expect((await desk.get()).notice).toBe(true)
    createInstallerShelf(() => folder).leaveNote('notOpened')
    updating()
    expect(await desk.get()).toMatchObject({ notice: true, update: { why: 'notOpened' } })
    await desk.dismiss()
    expect((await desk.get()).notice).toBe(false)
  })

  it('says why it stopped, and the browser is still a way', async () => {
    updating()
    bring = async () => {
      throw new Error('no')
    }
    await desk.step('get')
    await until({ kind: 'failed' })
    expect(await desk.download()).toBe(true)
    expect(open).toHaveBeenCalledExactlyOnceWith(GITHUB)
    expect(await desk.get()).toMatchObject({ opened: true })
    bring = (at) => writeFile(at, INSTALLER)
    await desk.step('get')
    expect(await desk.get()).toMatchObject({ opened: false })
    await until({ kind: 'ready' })
  })
})
