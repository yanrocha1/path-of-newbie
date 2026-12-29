import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { createServer, type Server } from 'node:http'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Poe2MyReport } from '../../../shared/poe2/report'
import { unpackReport } from '../../../shared/poe2/report/sent-report'
import { reportsShelf } from './my-reports'
import { pretendPhoto, pretendService, pretendStorage } from './pretend-report-service.test-data'
import { createReportDesk, type ReportToKeep } from './report-desk'

const HOUR = 3_600_000
const id = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const report = (n: number): ReportToKeep => ({
  id: id(n),
  text: `O texto inteiro ${n}`,
  extras: null,
  photos: [pretendPhoto()],
  about: { kind: 'broken', screen: 'tree', version: '0.12.0', error: null },
  start: `O texto\ninteiro ${n}`
})

let folder: string
let kept: ReturnType<typeof pretendStorage>
let service: { address: string; server: Server }
const asked: { url: string; headers: Record<string, unknown> }[] = []
const pc = { now: Date.now(), isOnline: true }
let told: Poe2MyReport[] = []

beforeEach(async () => {
  folder = await mkdtemp(path.join(tmpdir(), 'poe2-desk-'))
  kept = pretendStorage()
  service = await pretendService(kept.settings)
  asked.length = 0
  service.server.prependListener('request', (request) =>
    asked.push({ url: String(request.url), headers: { ...request.headers } })
  )
  Object.assign(pc, { now: Date.now(), isOnline: true })
  told = []
})
afterEach(async () => {
  service.server.closeAllConnections()
  service.server.close()
  await rm(folder, { recursive: true, force: true })
})

/** Opened again, it knows only what is on the disk. */
const open = (address = service.address) =>
  createReportDesk({
    shelf: reportsShelf(() => folder),
    address,
    isOnline: () => pc.isOnline,
    tell: (reports) => (told = reports),
    now: () => pc.now,
    patienceMs: 2_000
  })
const nowhere = async (): Promise<string> => {
  const server = createServer()
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = Object(server.address())
  await new Promise((resolve) => server.close(resolve))
  return `http://127.0.0.1:${port}/relato`
}
const texts = () => kept.reports().map((bytes) => unpackReport(bytes)?.text)
const files = async (): Promise<string[]> =>
  (await readdir(path.join(folder, 'poe2-reports'))).toSorted()
const questions = (): number => asked.filter(({ url }) => url === '/situacao').length

it('keeps what was pressed without internet and sends it whole when it is back, even opened again', async () => {
  const away = open(await nowhere())
  expect(await away.press(report(1))).toBe('queued')
  expect(told).toMatchObject([
    { number: id(1), state: 'queued', wait: 'offline', start: 'O texto inteiro 1' }
  ])
  expect(await files()).toEqual([`${id(1)}.report`, 'list.json'])

  const later = open()
  pc.isOnline = false
  await later.tick()
  expect(asked).toEqual([])
  pc.isOnline = true
  await later.tick()
  expect(texts()).toEqual(['O texto inteiro 1'])
  expect(unpackReport(kept.reports()[0]!)?.photos).toEqual([pretendPhoto()])
  expect(await later.mine()).toMatchObject([{ number: id(1), state: 'arrived', wait: null }])
  expect(await files()).toEqual(['list.json'])
  await later.tick()
  expect(asked.filter(({ url }) => url === '/relato')).toHaveLength(1)
})

it('never sends one the person gave up on', async () => {
  const desk = open(await nowhere())
  await desk.press(report(1))
  expect(await desk.cancel(id(1))).toBe(true)
  expect(await desk.cancel(id(1))).toBe(false)
  expect(await desk.mine()).toEqual([])
  expect(await files()).toEqual(['list.json'])
  await open().tick()
  expect(asked).toEqual([])
})

it('does not say it was taken back when it is already leaving', async () => {
  let let_go = (): void => undefined
  const { enter } = kept.gate
  kept.settings.PORTEIRO.enter = async (visit) => {
    await new Promise<void>((resolve) => (let_go = resolve))
    return enter(visit)
  }
  const desk = open()
  const going = desk.press(report(1))
  await vi.waitFor(() => expect(asked).toHaveLength(1))
  expect(await desk.cancel(id(1))).toBe(false)
  let_go()
  expect(await going).toBe('sent')
})

it('waits an hour for a service that is full, and tries no sooner', async () => {
  kept.settings.COM_FOTO_POR_DIA = '0'
  const desk = open()
  expect(await desk.press(report(1))).toBe('queued')
  expect(told).toMatchObject([{ state: 'queued', wait: 'full' }])
  pc.now += HOUR / 2
  await desk.tick()
  expect(asked).toHaveLength(1)
  kept.settings.COM_FOTO_POR_DIA = '40'
  pc.now += HOUR
  await desk.tick()
  expect(texts()).toHaveLength(1)
})

it('waits also behind the page of a hotel, and lets go of what the service refuses', async () => {
  let page: [number, string] = [200, '<html>Welcome</html>']
  const hotel = createServer((request, response) => {
    request.resume()
    response.writeHead(page[0]).end(page[1])
  })
  await new Promise<void>((resolve) => hotel.listen(0, '127.0.0.1', resolve))
  const desk = open(`http://127.0.0.1:${Object(hotel.address()).port}/relato`)
  expect(await desk.press(report(1))).toBe('queued')
  page = [413, '{"ok":false,"why":"size"}']
  expect(await desk.press(report(2))).toBe('refused')
  expect(await desk.mine()).toMatchObject([{ number: id(1), wait: 'strange' }])
  hotel.close()
})

it('lets ten wait and no more, and one pressed twice is one', async () => {
  const desk = open(await nowhere())
  for (let n = 1; n <= 10; n++) {
    expect(await desk.press(report(n))).toBe('queued')
  }
  expect(await desk.press(report(3))).toBe('queued')
  expect(await desk.press(report(11))).toBe('crowded')
  expect(await desk.mine()).toHaveLength(10)
})

it('asks what became of them with the number and the secret, and shows the answer as new once', async () => {
  const desk = open()
  await desk.press(report(1))
  await desk.look()
  expect(questions()).toBe(1)
  kept.states.set(id(1), '{"seen":true,"fixed":null,"answer":null}')
  pc.now += 7 * HOUR
  await desk.tick()
  expect(told).toMatchObject([{ state: 'seen', isNew: false }])
  kept.states.set(id(1), '{"seen":true,"fixed":"0.12.1","answer":"Era o mapa"}')
  pc.now += 7 * HOUR
  await desk.tick()
  const news = { state: 'fixed', fixed: '0.12.1', answer: 'Era o mapa', isNew: true }
  expect(told).toMatchObject([news])
  expect(await open().mine()).toMatchObject([news])
  expect(await desk.look()).toMatchObject([news])
  expect(await desk.mine()).toMatchObject([{ ...news, isNew: false }])
})

it('asks only with an open report, every six hours or when the list opens, and never of a fixed one', async () => {
  const desk = open()
  await desk.look()
  await desk.tick()
  expect(asked).toEqual([])
  await desk.press(report(1))
  await desk.tick()
  expect(questions()).toBe(1)
  await desk.look()
  pc.now += 5 * HOUR
  await desk.tick()
  // Closed and opened, it still remembers when it asked.
  await open().tick()
  expect(questions()).toBe(1)
  await desk.look()
  expect(questions()).toBe(2)
  kept.states.set(id(1), '{"seen":true,"fixed":"0.12.1","answer":null}')
  pc.now += 7 * HOUR
  await desk.tick()
  expect(questions()).toBe(3)
  pc.now += 7 * HOUR
  await desk.tick()
  await desk.look()
  expect(questions()).toBe(3)
  // Nothing in the question says who asks.
  const { headers } = asked.find(({ url }) => url === '/situacao')!
  expect(headers).toMatchObject({ 'user-agent': 'PathOfNewbie' })
  expect(headers).not.toHaveProperty('cookie')
})

it('stops asking of one the service no longer has, and of all after 90 days', async () => {
  const desk = open()
  await desk.press(report(1))
  kept.counted.clear()
  const other = await pretendService(pretendStorage().settings)
  other.server.on('request', ({ url }) => asked.push({ url: String(url), headers: {} }))
  const lost = open(other.address)
  await lost.tick()
  expect(questions()).toBe(1)
  pc.now += 7 * HOUR
  await lost.tick()
  expect(questions()).toBe(1)
  expect(await lost.mine()).toMatchObject([{ state: 'arrived' }])
  other.server.close()

  await desk.press(report(2))
  pc.now += 91 * 24 * HOUR
  await desk.tick()
  expect(questions()).toBe(1)
})

it('believes no answer that is not one of ours', async () => {
  const desk = open()
  await desk.press(report(1))
  kept.settings.PORTEIRO.opens = async () => [true]
  kept.settings.RELATOS.get = async () => '{"seen":true,"fixed":"<b>agora</b>","answer":null}'
  await desk.tick()
  expect(told).toMatchObject([{ state: 'arrived', fixed: null }])
})

it('forgets everything with the person, the texts and the secrets', async () => {
  const desk = open(await nowhere())
  await desk.press(report(1))
  const list = await readFile(path.join(folder, 'poe2-reports', 'list.json'), 'utf8')
  expect(list).toMatch(/"secret":"[0-9a-f]{64}"/)
  expect(await desk.forget()).toBe(true)
  expect(await readdir(folder)).toEqual([])
  expect(told).toEqual([])
  expect(await open().mine()).toEqual([])
})

it('begins again from a damaged list, and takes from it only what is whole', async () => {
  const desk = open()
  await desk.press(report(1))
  const file = path.join(folder, 'poe2-reports', 'list.json')
  const { askedAt, reports } = JSON.parse(await readFile(file, 'utf8'))
  const wrong = [null, 7, { ...reports[0], number: '../../x' }, { ...reports[0], secret: 'x' }]
  await writeFile(file, JSON.stringify({ askedAt, reports: [...wrong, ...reports] }))
  expect(await open().mine()).toHaveLength(1)
  await writeFile(file, '{"reports":[')
  expect(await open().mine()).toEqual([])
})
