import { mkdtemp, readdir, readFile, rm, stat, utimes, writeFile } from 'node:fs/promises'
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { PICTURE_AGAIN_MS, type PictureKey } from '../../../shared/poe2/game-pictures'
import {
  AWAY_MS,
  gamePictures,
  STOP_MS,
  TRY_AGAIN_MS,
  WIKI_AGAIN_MS,
  type GamePictures
} from './game-pictures'
import { PICTURE_ORIGIN } from './picture-address'
import { MOST_PICTURE_BYTES } from './picture-bytes'
import { requestPicture } from './picture-request'
import { madeUpPng, madeUpWebp } from './picture-samples.test-support'
import { pictureStore } from './picture-store'

/** Each has a picture of its own. */
const KEYS: readonly PictureKey[] = [
  'gem:Fireball',
  'gem:Contagion',
  'gem:Despair',
  'gem:Abiding Hex',
  'base:Sapphire Ring',
  'base:Fine Belt',
  "unique:Alpha's Howl",
  'unique:Ab Aeterno'
]
const [KEY, OTHER] = KEYS as readonly [PictureKey, PictureKey]

let folder: string
let site: Server
let here: string
let asked: IncomingMessage[]
let answer: (request: IncomingMessage, response: ServerResponse) => void
let clock: number

const picture = (response: ServerResponse, bytes = madeUpPng()): void => {
  response.writeHead(200, { 'content-type': 'image/png' }).end(bytes)
}
/** The program's own request, to a pretend site on this PC. */
const send = (url: string, init: RequestInit): Promise<Response> => {
  const at = [PICTURE_ORIGIN, 'https://www.poe2wiki.net'].find((one) => url.startsWith(`${one}/`))
  expect(at).toBeDefined()
  return fetch(url.replace(at!, `${here}/${at === PICTURE_ORIGIN ? 'game' : 'wiki'}`), init)
}
const open = (): GamePictures => gamePictures(folder, send, () => clock)
const kept = (): Promise<string[]> => readdir(path.join(folder, 'game-pictures')).catch(() => [])

beforeEach(async () => {
  folder = await mkdtemp(path.join(tmpdir(), 'poe2-pictures-'))
  asked = []
  clock = Date.parse('2026-12-24T12:00:00Z')
  answer = (_request, response) => picture(response)
  site = createServer((request, response) => {
    asked.push(request)
    answer(request, response)
  })
  await new Promise<void>((done) => site.listen(0, '127.0.0.1', done))
  here = `http://127.0.0.1:${(site.address() as AddressInfo).port}`
})
afterEach(async () => {
  site.closeAllConnections()
  await new Promise((done) => site.close(done))
  await rm(folder, { recursive: true, force: true })
})

it('does nothing until a picture is asked for', async () => {
  open()
  await new Promise((done) => setTimeout(done, 50))
  expect(asked).toEqual([])
  expect(await readdir(folder)).toEqual([])
})

it('fetches once, and later takes it from this PC', async () => {
  const first = await open().get(KEY)
  expect(first).toBe(`data:image/png;base64,${madeUpPng().toString('base64')}`)
  expect(await open().get(KEY)).toBe(first)
  expect(asked).toHaveLength(1)
  expect(await kept()).toHaveLength(1)
})

it('takes a WebP too', async () => {
  answer = (_request, response) => picture(response, madeUpWebp())
  expect(await open().get(KEY)).toMatch(/^data:image\/webp;base64,/)
})

it('says which program asks and nothing of the person', async () => {
  await open().get(KEY)
  const { method, headers } = asked[0]!
  expect(method).toBe('GET')
  expect(headers['user-agent']).toBe('PathOfNewbie/1.0 (game pictures)')
  expect(headers['accept-language']).toBe('en')
  for (const name of ['cookie', 'authorization', 'referer', 'origin']) {
    expect(headers).not.toHaveProperty(name)
  }
})

it('asks without the credentials of anything', async () => {
  const spy = vi.fn(async () => new Response(null, { status: 404 }))
  await requestPicture(`${PICTURE_ORIGIN}/a.png`, spy, new AbortController().signal)
  expect(spy).toHaveBeenCalledWith(
    `${PICTURE_ORIGIN}/a.png`,
    expect.objectContaining({ credentials: 'omit', redirect: 'manual', cache: 'no-store' })
  )
})

it.each([
  'https://example.com/a.png',
  'http://web.poecdn.com/a.png',
  'https://web.poecdn.com.example.com/a.png',
  'https://web.poecdn.com:8443/a.png',
  'https://www.poe2wiki.net/a.png',
  'https://www.poe2wiki.net/api.php?x=/images/a/ab/Name.png',
  'http://www.poe2wiki.net/images/a/ab/Name.png',
  'https://poe2wiki.net/images/a/ab/Name.png',
  'https://www.poe2wiki.net.example.com/images/a/ab/Name.png',
  'https://www.poe2wiki.net:8443/images/a/ab/Name.png',
  'https://me@www.poe2wiki.net/images/a/ab/Name.png',
  'https://www.poe2wiki.net/images/a/ab/../../../Name.png',
  'https://www.poe2wiki.net/images/a/ab/Name.svg'
])('never asks %s', async (address) => {
  const spy = vi.fn()
  expect(await requestPicture(address, spy, new AbortController().signal)).toEqual({
    is: 'nothing'
  })
  expect(spy).not.toHaveBeenCalled()
})

it('does not follow the site to another place', async () => {
  answer = (request, response) =>
    request.url === '/elsewhere'
      ? picture(response)
      : response.writeHead(302, { location: `${here}/elsewhere` }).end()
  expect(await open().get(KEY)).toBeNull()
  expect(asked).toHaveLength(1)
})

it.each([
  ['a page called a picture', Buffer.from('<html>'.repeat(30))],
  ['more than 300 KB', madeUpPng({ padding: MOST_PICTURE_BYTES })]
])('keeps nothing of %s', async (_what, bytes) => {
  // Without its size said ahead, it has to be noticed on the way.
  answer = (_request, response) => {
    response.writeHead(200, { 'content-type': 'image/png' })
    response.write(bytes.subarray(0, 50))
    response.end(bytes.subarray(50))
  }
  expect(await open().get(KEY)).toBeNull()
  expect(await kept()).toEqual([])
})

it('has at most four on the way, and one for each picture', async () => {
  const held: ServerResponse[] = []
  answer = (_request, response) => void held.push(response)
  const pictures = open()
  const all = [...KEYS, ...KEYS].map((key) => pictures.get(key))
  await vi.waitFor(() => expect(held).toHaveLength(4))
  await new Promise((done) => setTimeout(done, 50))
  expect(held).toHaveLength(4)
  picture(held[0]!)
  await vi.waitFor(() => expect(held).toHaveLength(5))
  answer = (_request, response) => picture(response)
  held.slice(1).forEach((response) => picture(response))
  expect((await Promise.all(all)).every(Boolean)).toBe(true)
  expect(asked).toHaveLength(KEYS.length)
})

it('tries a failed one again only hours later, also after the app is closed', async () => {
  answer = (_request, response) => response.writeHead(404).end()
  expect(await open().get(KEY)).toBeNull()
  answer = (_request, response) => picture(response)
  clock += TRY_AGAIN_MS - 1
  const pictures = open()
  expect(await pictures.get(KEY)).toBeNull()
  expect(asked).toHaveLength(1)
  // The others are not to blame.
  expect(await pictures.get(OTHER)).not.toBeNull()
  clock += 1
  expect(await pictures.get(KEY)).not.toBeNull()
})

it('is quiet without internet, and tries again minutes after or when the app is opened', async () => {
  let isAway = true
  let tries = 0
  const reach = (url: string, init: RequestInit): Promise<Response> => {
    tries += 1
    return isAway ? Promise.reject(new Error('offline')) : send(url, init)
  }
  const pictures = gamePictures(folder, reach, () => clock)
  expect(await pictures.get(KEY)).toBeNull()
  expect(await pictures.get(OTHER)).toBeNull()
  isAway = false
  clock += AWAY_MS - 1
  expect(await pictures.get(KEY)).toBeNull()
  expect(tries).toBe(2)
  expect(await gamePictures(folder, reach, () => clock).get(OTHER)).not.toBeNull()
  clock += 1
  expect(await pictures.get(KEY)).not.toBeNull()
})

it('has the site asked again each time a screen asks by itself without internet', async () => {
  let tries = 0
  const pictures = gamePictures(
    folder,
    () => {
      tries += 1
      return Promise.reject(new Error('offline'))
    },
    () => clock
  )
  await pictures.get(KEY)
  for (const wait of PICTURE_AGAIN_MS) {
    clock += wait
    await pictures.get(KEY)
  }
  expect(tries).toBe(1 + PICTURE_AGAIN_MS.length)
})

it('does not take a picture cut on the way for one that is not there', async () => {
  answer = (_request, response) => {
    response.writeHead(200, { 'content-length': '5000' })
    response.write(madeUpPng(), () => response.destroy())
  }
  const pictures = open()
  expect(await pictures.get(KEY)).toBeNull()
  expect(await kept()).toEqual([])
  answer = (_request, response) => picture(response)
  clock += AWAY_MS
  expect(await pictures.get(KEY)).not.toBeNull()
})

it.each([401, 403, 429, 503])('stops everything for a day after a %i', async (status) => {
  const pictures = open()
  await pictures.get(OTHER)
  const held: ServerResponse[] = []
  answer = (_request, response) => void held.push(response)
  // A unique would go on to its base, which another site may have.
  const all = KEYS.filter((key) => key !== OTHER && !key.startsWith('unique:')).map((key) =>
    pictures.get(key)
  )
  await vi.waitFor(() => expect(held).toHaveLength(4))
  held[0]!.writeHead(status).end()
  // Those on the way end too, and the ones in line never leave.
  expect(await Promise.all(all)).toEqual(all.map(() => null))
  expect(asked).toHaveLength(5)
  answer = (_request, response) => picture(response)
  clock += STOP_MS - 1
  const later = open()
  expect(await later.get(KEY)).toBeNull()
  expect(await later.get(OTHER)).not.toBeNull()
  expect(asked).toHaveLength(5)
  clock += 1
  expect(await later.get('gem:Despair')).not.toBeNull()
})

it('shows and fetches nothing while the person wants none, and remembers it', async () => {
  const pictures = open()
  expect(await pictures.isOn()).toBe(true)
  await pictures.get(KEY)
  answer = () => {}
  const onItsWay = pictures.get(OTHER)
  await vi.waitFor(() => expect(asked).toHaveLength(2))
  await pictures.setOn(false)
  expect(await onItsWay).toBeNull()
  const later = open()
  expect(await later.isOn()).toBe(false)
  expect(await later.get(KEY)).toBeNull()
  expect(await later.get('gem:Despair')).toBeNull()
  expect(asked).toHaveLength(2)
  answer = (_request, response) => picture(response)
  await later.setOn(true)
  expect(await later.get(KEY)).not.toBeNull()
  // Stopped by the person: not a failure to wait for.
  expect(await later.get(OTHER)).not.toBeNull()
})

it('starts off when the choice cannot be read', async () => {
  await writeFile(path.join(folder, 'poe2-game-pictures.json'), '{"on":tr')
  expect(await open().isOn()).toBe(false)
})

it('fetches again a kept file that was damaged', async () => {
  await open().get(KEY)
  const [name] = await kept()
  await writeFile(path.join(folder, 'game-pictures', name!), 'broken')
  expect(await open().get(KEY)).not.toBeNull()
  expect(asked).toHaveLength(2)
})

it('erases the oldest when the folder is full', async () => {
  const place = path.join(folder, 'game-pictures')
  const bytes = madeUpPng({ padding: 1000 })
  const store = pictureStore(place, bytes.length * 3)
  const names: string[] = []
  for (const [at, address] of ['a', 'b', 'c'].entries()) {
    await store.keep(address, bytes)
    const name = (await readdir(place)).find((one) => !names.includes(one))!
    names.push(name)
    await utimes(path.join(place, name), at + 1, at + 1)
  }
  await Promise.all([store.keep('d', bytes), store.keep('e', bytes)])
  expect(await Promise.all(['a', 'b', 'c', 'd', 'e'].map((one) => store.read(one)))).toEqual([
    null,
    null,
    bytes,
    bytes,
    bytes
  ])
  const sizes = (await readdir(place)).map(
    async (name) => (await stat(path.join(place, name))).size
  )
  expect((await Promise.all(sizes)).reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(
    bytes.length * 3
  )
  expect(await readFile(path.join(place, names[2]!))).toEqual(bytes)
})

/** Only the wiki has these: a stone, and the drawing of a skill. */
const STONE: PictureKey = 'gem:Amplification'
const SKILL: PictureKey = 'gem:Anchor Drop'
const placesAsked = (): (string | undefined)[] => asked.map(({ url }) => url?.split('/')[1])

it('asks the wiki once for each person, by the name of the app, and says which one is a square', async () => {
  const first = await open().get(SKILL)
  expect(first).toMatch(/^data:image\/png;base64,[\w+/=]+#skill$/)
  expect(await open().get(SKILL)).toBe(first)
  expect(await open().get(STONE)).not.toContain('#')
  expect(placesAsked()).toEqual(['wiki', 'wiki'])
  expect(asked[0]!.headers['user-agent']).toBe('PathOfNewbie/1.0 (game pictures)')
})

it('does not insist with the wiki, also after the app is closed', async () => {
  answer = (_request, response) => response.writeHead(404).end()
  expect(await open().get(STONE)).toBeNull()
  answer = (_request, response) => picture(response)
  clock += WIKI_AGAIN_MS - 1
  expect(await open().get(STONE)).toBeNull()
  expect(asked).toHaveLength(1)
  clock += 1
  expect(await open().get(STONE)).not.toBeNull()
})

it('goes on with the game’s own site when the wiki refuses', async () => {
  answer = (_request, response) => response.writeHead(403).end()
  expect(await open().get(STONE)).toBeNull()
  answer = (_request, response) => picture(response)
  expect(await open().get(SKILL)).toBeNull()
  expect(await open().get(KEY)).not.toBeNull()
  expect(placesAsked()).toEqual(['wiki', 'game'])
})

it('shows the base of a unique whose picture did not come', async () => {
  answer = (request, response) =>
    request.url?.includes('AkosAnswer') ? response.writeHead(404).end() : picture(response)
  expect(await open().get("unique:Ako's Answer")).not.toBeNull()
  expect(asked).toHaveLength(2)
})
