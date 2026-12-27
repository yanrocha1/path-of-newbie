import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import {
  link,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rename,
  rm,
  symlink,
  writeFile
} from 'node:fs/promises'
import {
  createServer,
  type IncomingMessage,
  type RequestListener,
  type Server,
  type ServerResponse
} from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ReleaseToGet, UpdateStep } from '../../../shared/poe2/app-version'
import { fetchInstaller, UpdateStopped } from './installer-fetch'
import { createInstallerOpener, INSTALLER_ARGS } from './installer-opener'
import { createInstallerShelf, type InstallerShelf } from './installer-shelf'
import { isSameFileNow } from './same-file'
import { createUpdateDesk, type UpdateDesk } from './update-desk'
import { installerFetch } from './version-fetch'

const BYTES = Buffer.alloc(300_000, 'a pretend installer ')
const RELEASE_PATH = '/someone/app/releases/download/v0.4.3/Setup.exe'
const SIGNED = 'https://release-assets.githubusercontent.com/files/1?sig=abc'
const ALLOWED = '/release-assets.'
const release = (version = '0.4.3', bytes = BYTES): ReleaseToGet => ({
  version,
  link: `https://github.com${RELEASE_PATH}`,
  file: { sha256: createHash('sha256').update(bytes).digest('hex'), size: bytes.length }
})
const RELEASE = release()

let server: Server
let asked: IncomingMessage[]
let give: RequestListener
let folder: string
let shelf: InstallerShelf
let playing: boolean | null
let steps: UpdateStep[]
let silenceMs: number
let stillMs: number
let leastBytes: number
const open = vi.fn(async (_path: string, _wanted: ReleaseToGet['file']) => {})
let desk: UpdateDesk

const whole = (_request: IncomingMessage, response: ServerResponse): void => {
  response.writeHead(200, { 'Content-Length': BYTES.length }).end(BYTES)
}
/** As GitHub does: the address of the release sends to a signed one, where the bytes are. */
const fromGitHub =
  (then: RequestListener = whole): RequestListener =>
  (request, response) =>
    request.url?.startsWith('/github.com/')
      ? response.writeHead(302, { Location: SIGNED }).end()
      : then(request, response)

function begin(): UpdateDesk {
  const env = {
    POE2_PRETEND_VERSION_FILE: `http://127.0.0.1:${(server.address() as AddressInfo).port}/v.json`
  }
  const fetchFn = installerFetch(false, env)!
  shelf = createInstallerShelf(() => folder)
  desk = createUpdateDesk({
    shelf,
    fetchInstaller: (wanted, to, signal, onBytes) =>
      fetchInstaller({
        release: wanted,
        path: to,
        signal,
        onBytes,
        fetchFn,
        silenceMs,
        leastBytes
      }),
    isGameOpen: async () => playing,
    open,
    stillMs
  })
  desk.listen(() => steps.push(desk.step()))
  return desk
}
const until = (kind: UpdateStep['kind']): Promise<void> =>
  vi.waitFor(() => expect(desk.step().kind).toBe(kind), { timeout: 12_000, interval: 5 })
const inFolder = (): Promise<string[]> => readdir(path.join(folder, 'poe2-update')).catch(() => [])
async function download(): Promise<void> {
  await desk.aim(RELEASE)
  desk.start()
  await until('ready')
}

beforeEach(async () => {
  asked = []
  give = fromGitHub()
  server = createServer((request, response) => {
    asked.push(request)
    give(request, response)
  })
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  folder = await mkdtemp(path.join(tmpdir(), 'poe2-update-'))
  playing = false
  steps = []
  silenceMs = 20_000
  stillMs = 20_000
  leastBytes = 1
  vi.clearAllMocks()
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  begin()
})
afterEach(async () => {
  await desk.cancel()
  server.closeAllConnections()
  await new Promise((done) => server.close(done))
  await rm(folder, { recursive: true, force: true })
  vi.restoreAllMocks()
})

describe('downloading', () => {
  it('brings the published file, telling how it goes, and only after the press', async () => {
    await desk.aim(RELEASE)
    expect(asked).toHaveLength(0)
    desk.start()
    await until('ready')
    expect(readFileSync(shelf.pathOf(RELEASE)).equals(BYTES)).toBe(true)
    expect(steps[0]).toEqual({ kind: 'downloading', percent: 0 })
    expect(steps).toContainEqual({ kind: 'downloading', percent: 100 })
    expect(steps.length).toBeLessThan(105)
    expect(await inFolder()).toEqual([path.basename(shelf.pathOf(RELEASE))])
  })

  it('says nothing of the person nor of this PC', async () => {
    await download()
    expect(asked.map(({ url }) => url)).toEqual([
      `/github.com${RELEASE_PATH}`,
      '/release-assets.githubusercontent.com/files/1?sig=abc'
    ])
    for (const { headers } of asked) {
      expect(Object.keys(headers).sort()).toEqual([
        'accept',
        'accept-encoding',
        'accept-language',
        'connection',
        'host',
        'sec-fetch-mode',
        'user-agent'
      ])
      expect(headers['user-agent']).toBe('PathOfNewbie')
    }
  })

  const cut: RequestListener = (_request, response) => {
    response.writeHead(200, { 'Content-Length': BYTES.length })
    response.write(BYTES.subarray(0, 100_000), () => response.destroy())
  }
  const chunked =
    (bytes: Buffer): RequestListener =>
    (_request, response) => {
      response.writeHead(200, { 'Transfer-Encoding': 'chunked' }).end(bytes)
    }
  /** The right bytes wait at the other place, so only the place itself is wrong. */
  const to =
    (place: string): RequestListener =>
    (request, response) => {
      if (place !== SIGNED && !request.url?.startsWith(ALLOWED)) {
        whole(request, response)
        return
      }
      response.writeHead(302, { Location: place }).end()
    }
  const endless: RequestListener = (_request, response) => {
    response.writeHead(200, { 'Transfer-Encoding': 'chunked' })
    const more = (): void => {
      if (!response.destroyed) {
        response.write(BYTES, () => setTimeout(more, 5))
      }
    }
    more()
  }
  it.each([
    ['another file of the same size', chunked(Buffer.alloc(BYTES.length, 'x')), 'wrong'],
    ['a file larger than told', chunked(Buffer.concat([BYTES, BYTES])), 'wrong'],
    ['a file that never ends', endless, 'wrong'],
    [
      'a file that says it is larger',
      (_: IncomingMessage, response: ServerResponse) =>
        void response.writeHead(200, { 'Content-Length': BYTES.length * 2 }).end(),
      'wrong'
    ],
    ['a file smaller than told', chunked(BYTES.subarray(1)), 'internet'],
    ['a file cut without a word', chunked(BYTES.subarray(0, 1_000)), 'internet'],
    ['the internet gone in the middle', cut, 'internet'],
    [
      'a file that is not there',
      (_: IncomingMessage, response: ServerResponse) => void response.writeHead(404).end(),
      'internet'
    ],
    ['another place', to('https://evil.example/Setup.exe'), 'place'],
    ['another place of the same service', to('https://github.com/login'), 'place'],
    ['Google Drive', to('https://drive.google.com/file/d/abc/view'), 'place'],
    ['a place without a lock', to(SIGNED.replace('https', 'http')), 'place'],
    ['a place with a user', to(SIGNED.replace('//', '//me:secret@')), 'place'],
    ['a place with a port', to(SIGNED.replace('.com', '.com:8443')), 'place'],
    [
      'a chain that ends elsewhere',
      (request: IncomingMessage, response: ServerResponse) =>
        void response
          .writeHead(302, {
            Location: request.url?.startsWith(ALLOWED)
              ? 'https://objects.githubusercontent.com/files/1'
              : 'https://evil.example/Setup.exe'
          })
          .end(),
      'place'
    ],
    ['a file of this PC', to('file:///C:/Windows/notepad.exe'), 'place'],
    ['itself for ever', to(SIGNED), 'place']
  ] as const)('refuses %s, and leaves nothing behind', async (_what, then, why) => {
    give = fromGitHub(then)
    await desk.aim(RELEASE)
    desk.start()
    await until('failed')
    expect(desk.step()).toEqual({ kind: 'failed', why })
    expect(
      asked
        .map(({ url }) => url)
        .filter((url) => !/^\/(github\.com\/someone|release-assets|objects)/.test(url!))
    ).toEqual([])
    expect(await inFolder()).toEqual([])
    desk.install()
    expect(open).not.toHaveBeenCalled()
    give = fromGitHub()
    desk.start()
    await until('ready')
  })

  it('gives up when nothing comes for long, and not while it still comes', async () => {
    silenceMs = 1_500
    begin()
    give = fromGitHub((_request, response) => {
      response.writeHead(200, { 'Content-Length': BYTES.length })
      let sent = 0
      const more = (): void => {
        response.write(BYTES.subarray(sent, (sent += 30_000)))
        if (sent < BYTES.length / 2) {
          setTimeout(more, 400)
        }
      }
      more()
    })
    await desk.aim(RELEASE)
    desk.start()
    await until('failed')
    expect(desk.step()).toEqual({ kind: 'failed', why: 'internet' })
    expect(steps).toContainEqual({ kind: 'downloading', percent: 50 })
  })

  it('gives up on a byte now and then, that would never end', async () => {
    silenceMs = 600
    leastBytes = 10_000
    begin()
    give = fromGitHub((_request, response) => {
      response.writeHead(200, { 'Content-Length': BYTES.length })
      const drop = setInterval(() => response.write('a'), 50)
      response.on('close', () => clearInterval(drop))
    })
    await desk.aim(RELEASE)
    desk.start()
    await vi.waitFor(() => expect(desk.step()).toEqual({ kind: 'failed', why: 'internet' }), 4_000)
    expect(await inFolder()).toEqual([])
  })

  it('says that nothing comes, and takes it back when it comes again', async () => {
    stillMs = 300
    begin()
    let goOn = (): void => {}
    give = fromGitHub((_request, response) => {
      response.writeHead(200, { 'Content-Length': BYTES.length })
      response.write(BYTES.subarray(0, 150_000))
      goOn = () => {
        // Less than one percent: any byte counts.
        response.write(BYTES.subarray(150_000, 150_100))
        setTimeout(() => response.end(BYTES.subarray(150_100)), 100)
      }
    })
    await desk.aim(RELEASE)
    desk.start()
    await vi.waitFor(() =>
      expect(desk.step()).toEqual({ kind: 'downloading', percent: 50, isStalled: true })
    )
    steps = []
    goOn()
    await until('ready')
    expect(steps[0]).toEqual({ kind: 'downloading', percent: 50 })
    expect(readFileSync(shelf.pathOf(RELEASE)).equals(BYTES)).toBe(true)
  })

  it('begins again at a press while nothing comes, and never looks cancelled', async () => {
    stillMs = 300
    begin()
    give = fromGitHub((_request, response) => {
      response.writeHead(200, { 'Content-Length': BYTES.length })
      response.write(BYTES.subarray(0, 150_000))
    })
    await desk.aim(RELEASE)
    desk.start()
    await vi.waitFor(() => expect(desk.step()).toMatchObject({ isStalled: true }))
    give = fromGitHub()
    steps = []
    desk.start()
    desk.start()
    expect(desk.step()).toEqual({ kind: 'downloading', percent: 0 })
    await until('ready')
    expect(new Set(steps.map(({ kind }) => kind))).toEqual(new Set(['downloading', 'ready']))
    expect(asked).toHaveLength(4)
    expect(readFileSync(shelf.pathOf(RELEASE)).equals(BYTES)).toBe(true)
  })

  it('says when the disk has no room', async () => {
    const full = createUpdateDesk({
      shelf: {
        ...shelf,
        makeRoom: async () => {
          throw new UpdateStopped('disk')
        }
      },
      fetchInstaller: vi.fn(),
      isGameOpen: async () => false,
      open
    })
    await full.aim(RELEASE)
    full.start()
    await vi.waitFor(() => expect(full.step()).toEqual({ kind: 'failed', why: 'disk' }))
    const huge = { ...RELEASE, file: { ...RELEASE.file, size: Number.MAX_SAFE_INTEGER } }
    await expect(shelf.makeRoom(huge)).rejects.toMatchObject({ why: 'disk' })
    // The disk fills up in the middle.
    const fetchFn = installerFetch(false, {
      POE2_PRETEND_VERSION_FILE: `http://127.0.0.1:${(server.address() as AddressInfo).port}/`
    })!
    const { signal } = new AbortController()
    const noFolder = path.join(folder, 'gone', 'x.part')
    await expect(
      fetchInstaller({ release: RELEASE, path: noFolder, signal, onBytes: () => {}, fetchFn })
    ).rejects.toMatchObject({ why: 'disk' })
  })

  it('takes two presses as one', async () => {
    await desk.aim(RELEASE)
    desk.start()
    desk.start()
    await until('ready')
    desk.start()
    expect(asked).toHaveLength(2)
    desk.install()
    desk.install()
    await vi.waitFor(() => expect(open).toHaveBeenCalled())
    await until('ready')
    expect(open).toHaveBeenCalledOnce()
  })

  it('stops when the person cancels, and begins again when they press again', async () => {
    give = fromGitHub((_request, response) => {
      response.writeHead(200, { 'Content-Length': BYTES.length })
      response.write(BYTES.subarray(0, 150_000))
    })
    await desk.aim(RELEASE)
    desk.start()
    await vi.waitFor(() => expect(desk.step()).toEqual({ kind: 'downloading', percent: 50 }))
    await desk.cancel()
    expect(desk.step()).toEqual({ kind: 'idle' })
    expect(await inFolder()).toEqual([])
    give = fromGitHub()
    desk.start()
    await until('ready')
  })
})

describe('the folder', () => {
  it('still has the file when the app opens again, and drops one cut by the closing', async () => {
    await download()
    begin()
    await desk.aim(RELEASE)
    expect(desk.step().kind).toBe('ready')
    await rm(shelf.pathOf(RELEASE))
    await writeFile(shelf.partOf(RELEASE), 'half')
    begin()
    await desk.aim(RELEASE)
    expect(desk.step().kind).toBe('idle')
    expect(await inFolder()).toEqual([])
  })

  it('keeps no file of another version, nor one after it was installed', async () => {
    await download()
    const next = release('0.4.4', Buffer.from('another'))
    await desk.aim(next)
    expect(desk.step().kind).toBe('idle')
    expect(await inFolder()).toEqual([])
    await desk.aim(RELEASE)
    desk.start()
    await until('ready')
    await desk.aim(null)
    expect(desk.step().kind).toBe('idle')
    expect(await inFolder()).toEqual([])
  })

  it('stops the download of a version that is no longer the one told', async () => {
    give = fromGitHub((_request, response) => {
      response.writeHead(200, { 'Content-Length': BYTES.length })
      response.write(BYTES.subarray(0, 150_000))
    })
    await desk.aim(RELEASE)
    desk.start()
    await vi.waitFor(() => expect(desk.step()).toMatchObject({ percent: 50 }))
    // Asked about the same one again, it goes on.
    await desk.aim(RELEASE)
    expect(desk.step()).toMatchObject({ kind: 'downloading' })
    await desk.aim(null)
    expect(desk.step()).toEqual({ kind: 'idle' })
    expect(await inFolder()).toEqual([])
  })
})

describe('a folder somebody else arranged', () => {
  let theirs: string
  const place = (): string => path.join(folder, 'poe2-update')
  beforeEach(async () => {
    theirs = path.join(folder, 'documents')
    await mkdir(theirs)
    await writeFile(path.join(theirs, 'letter.txt'), 'dear')
  })

  it('that is a link to another place loses the link, and nothing there is touched', async () => {
    await symlink(theirs, place(), 'junction')
    await desk.aim(RELEASE)
    expect(await readdir(theirs)).toEqual(['letter.txt'])
    await symlink(theirs, place(), 'junction')
    desk.start()
    await until('ready')
    expect(await readdir(theirs)).toEqual(['letter.txt'])
    expect(await inFolder()).toEqual([path.basename(shelf.pathOf(RELEASE))])
  })

  it('that becomes a link after the download opens nothing', async () => {
    await download()
    await rename(place(), path.join(folder, 'moved'))
    await symlink(path.join(folder, 'moved'), place(), 'junction')
    expect(isSameFileNow(shelf.pathOf(RELEASE), RELEASE.file)).toBe(false)
    desk.install()
    await until('failed')
    expect(desk.step()).toEqual({ kind: 'failed', why: 'wrong' })
    expect(open).not.toHaveBeenCalled()
    expect(await readdir(path.join(folder, 'moved'))).toHaveLength(1)
  })

  it('never writes over a file that waits under the name of the download', async () => {
    await desk.aim(RELEASE)
    await mkdir(place())
    await link(path.join(theirs, 'letter.txt'), shelf.partOf(RELEASE))
    desk.start()
    await until('ready')
    expect(await readFile(path.join(theirs, 'letter.txt'), 'utf8')).toBe('dear')
  })

  it.runIf(process.platform !== 'win32')('opens no link in the place of the file', async () => {
    await download()
    const file = shelf.pathOf(RELEASE)
    await rename(file, path.join(theirs, 'x.exe'))
    await symlink(path.join(theirs, 'x.exe'), file)
    expect(isSameFileNow(file, RELEASE.file)).toBe(false)
  })
})

it('begins once, and only when the folder was tidied, however early the presses are', async () => {
  const gate = Promise.withResolvers<void>()
  const keepOnly = vi.fn(async (wanted: ReleaseToGet | null) => {
    await gate.promise
    return shelf.keepOnly(wanted)
  })
  const bring = vi.fn((_release: ReleaseToGet, to: string) => writeFile(to, BYTES))
  desk = createUpdateDesk({
    shelf: { ...shelf, keepOnly },
    fetchInstaller: bring,
    isGameOpen: async () => false,
    open
  })
  const aimed = desk.aim(RELEASE)
  await vi.waitFor(() => expect(keepOnly).toHaveBeenCalled())
  desk.start()
  desk.start()
  await new Promise((done) => setTimeout(done, 20))
  expect(bring).not.toHaveBeenCalled()
  gate.resolve()
  await aimed
  await until('ready')
  expect(bring).toHaveBeenCalledOnce()
})

describe('installing', () => {
  it('waits while the game is open, and opens the file after it closes', async () => {
    playing = true
    await download()
    expect(desk.step()).toEqual({ kind: 'ready', isPlaying: true })
    desk.install()
    await vi.waitFor(() => expect(steps.at(-1)).toEqual({ kind: 'ready', isPlaying: true }))
    expect(open).not.toHaveBeenCalled()
    playing = false
    desk.install()
    await vi.waitFor(() =>
      expect(open).toHaveBeenCalledExactlyOnceWith(shelf.pathOf(RELEASE), RELEASE.file)
    )
  })

  it('waits also for a game opened while the file was being read', async () => {
    await download()
    const isGameOpen = vi.fn(async () => {
      playing = true
      return existsSync(shelf.pathOf(RELEASE)) && hasRead
    })
    let hasRead = false
    const late = createUpdateDesk({
      shelf: {
        ...shelf,
        has: async (wanted) => {
          const isThere = await shelf.has(wanted)
          hasRead = late.step().kind === 'installing'
          return isThere
        }
      },
      fetchInstaller: vi.fn(),
      isGameOpen,
      open
    })
    await late.aim(RELEASE)
    late.install()
    await vi.waitFor(() => expect(late.step()).toEqual({ kind: 'ready', isPlaying: true }))
    expect(open).not.toHaveBeenCalled()
  })

  it('looks at the file once more: a changed one is deleted, and never opened', async () => {
    await download()
    await writeFile(shelf.pathOf(RELEASE), Buffer.alloc(BYTES.length, 'y'))
    desk.install()
    await until('failed')
    expect(desk.step()).toEqual({ kind: 'failed', why: 'wrong' })
    expect(await inFolder()).toEqual([])
    expect(open).not.toHaveBeenCalled()
  })

  const closing = (start: () => boolean, isClosing = () => true) => {
    let end = (): void => {}
    const app = {
      atTheEnd: (then: () => void) => {
        end = then
        return () => {
          end = () => {}
        }
      },
      close: vi.fn(async () => {}),
      isClosing,
      start: vi.fn(start),
      reopen: vi.fn(),
      leaveNote: vi.fn((why) => shelf.leaveNote(why))
    }
    return { app, opener: createInstallerOpener(app, 5), end: () => end() }
  }

  it('opens the installer only when the app has ended', async () => {
    await download()
    const { app, opener, end } = closing(() => true)
    void opener(shelf.pathOf(RELEASE), RELEASE.file)
    await vi.waitFor(() => expect(app.close).toHaveBeenCalled())
    expect(app.start).not.toHaveBeenCalled()
    end()
    expect(app.start).toHaveBeenCalledExactlyOnceWith(shelf.pathOf(RELEASE), INSTALLER_ARGS)
    expect(app.reopen).not.toHaveBeenCalled()
  })

  it.each([
    ['Windows does not open it', () => false, 'notOpened'],
    [
      'opening it fails',
      () => {
        throw new Error('no')
      },
      'notOpened'
    ],
    ['the file was changed at the last moment', null, 'wrong']
  ] as const)('comes back as it was when %s, and says so', async (_what, start, why) => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    await download()
    const { app, opener, end } = closing(start ?? (() => true))
    void opener(shelf.pathOf(RELEASE), RELEASE.file)
    await vi.waitFor(() => expect(app.close).toHaveBeenCalled())
    if (!start) {
      await writeFile(shelf.pathOf(RELEASE), Buffer.alloc(BYTES.length, 'y'))
    }
    end()
    expect(app.start).toHaveBeenCalledTimes(start ? 1 : 0)
    expect(app.reopen).toHaveBeenCalledOnce()
    begin()
    await desk.aim(RELEASE)
    expect(desk.step()).toEqual({ kind: 'failed', why })
    // Said once.
    begin()
    await desk.aim(RELEASE)
    expect(desk.step().kind).toBe(start ? 'ready' : 'idle')
  })

  it('comes back even when why it did cannot be written', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    await download()
    const { app, opener, end } = closing(() => false)
    app.leaveNote.mockImplementation(() => {
      throw new Error('the disk is full')
    })
    void opener(shelf.pathOf(RELEASE), RELEASE.file)
    await vi.waitFor(() => expect(app.close).toHaveBeenCalled())
    expect(end).not.toThrow()
    expect(app.reopen).toHaveBeenCalledOnce()
  })

  it('forgets the installer when the app did not close after all', async () => {
    await download()
    let isClosing = true
    const { app, opener, end } = closing(
      () => true,
      () => isClosing
    )
    const stayed = opener(shelf.pathOf(RELEASE), RELEASE.file)
    await vi.waitFor(() => expect(app.close).toHaveBeenCalled())
    isClosing = false
    await stayed
    end()
    expect(app.start).not.toHaveBeenCalled()
  })
})

it('downloads nothing in a copy that may not', async () => {
  expect(installerFetch(false, {})).toBeNull()
  expect(
    installerFetch(false, { POE2_PRETEND_VERSION_FILE: 'https://evil.example/v.json' })
  ).toBeNull()
  // The app people have never takes a pretend server.
  expect(installerFetch(true, { POE2_PRETEND_VERSION_FILE: 'http://127.0.0.1:1/v.json' })).toBe(
    globalThis.fetch
  )
  const none = createUpdateDesk({
    shelf,
    fetchInstaller: null,
    isGameOpen: async () => false,
    open
  })
  await mkdir(path.join(folder, 'poe2-update'))
  await none.aim(RELEASE)
  none.start()
  expect(none.canGet(RELEASE)).toBe(false)
  expect(none.step()).toEqual({ kind: 'idle' })
  expect(existsSync(shelf.pathOf(RELEASE))).toBe(false)
})
