import { mkdtemp, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { createServer, type Server } from 'node:http'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Poe2MyReport } from '../../../shared/poe2/report'
import { unpackReport } from '../../../shared/poe2/report/sent-report'
import { reportsShelf, type ReportsShelf } from './my-reports'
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

const shelf = (): ReportsShelf => reportsShelf(() => folder)
/** Opened again, it knows only what is on the disk. */
const open = (address = service.address, own = shelf()) =>
  createReportDesk({
    shelf: own,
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

it('asks only with an open report, every six hours or when the list opens', async () => {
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
  // Nothing in the question says who asks.
  const { headers } = asked.find(({ url }) => url === '/situacao')!
  expect(headers).toMatchObject({ 'user-agent': 'PathOfNewbie' })
  expect(headers).not.toHaveProperty('cookie')
})

it('brings what is written after a fix, and goes on asking until the 90 days', async () => {
  const desk = open()
  await desk.press(report(1))
  kept.states.set(id(1), '{"seen":true,"fixed":"0.12.1","answer":null}')
  await desk.tick()
  await desk.look()
  expect(told).toMatchObject([{ state: 'fixed', fixed: '0.12.1', answer: null, isNew: false }])
  kept.states.set(id(1), '{"seen":true,"fixed":"0.12.2","answer":"Era o mapa"}')
  pc.now += 20 * 24 * HOUR
  await desk.tick()
  expect(told).toMatchObject([
    { state: 'fixed', fixed: '0.12.2', answer: 'Era o mapa', isNew: true }
  ])
  const before = questions()
  pc.now += 71 * 24 * HOUR
  await desk.tick()
  expect(questions()).toBe(before)
})

it('asks of all of them, also when they are more than one question takes', async () => {
  const list = Array.from({ length: 45 }, (_, n) => ({
    number: id(n),
    secret: 'c3'.repeat(32),
    at: pc.now,
    kind: 'idea',
    start: '',
    queue: null,
    state: { seen: true, fixed: '0.12.1', answer: null }
  }))
  await shelf().save({ askedAt: 0, reports: list as never, gone: [] })
  kept.settings.PORTEIRO.opens = async ({ asks }) => asks.map(() => true)
  kept.settings.RELATOS.get = async () => '{"seen":true,"fixed":"0.12.1","answer":"Oi"}'
  const desk = open()
  await desk.tick()
  expect(questions()).toBe(2)
  expect((await desk.mine()).filter(({ answer }) => answer === 'Oi')).toHaveLength(45)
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

/** The app dies at one step of the disk: that step and all after it never happen. */
function dyingAt(step: 'save' | 'drop', real = shelf()): ReportsShelf {
  let isDead = false
  const never = (): Promise<never> => new Promise(() => {})
  const alive =
    <Args extends unknown[], Result>(name: string, act: (...args: Args) => Promise<Result>) =>
    (...args: Args): Promise<Result> => {
      isDead ||= name === step
      return isDead ? never() : act(...args)
    }
  return { ...real, save: alive('save', real.save), drop: alive('drop', real.drop) }
}
const whole = async (name: string): Promise<void> =>
  vi.waitFor(async () => expect(await files()).toContain(name))

it('finds again the report the app died on before it was in the list, and sends it once', async () => {
  void open(undefined, dyingAt('save')).press({
    ...report(1),
    text: 'Relato de problema\n\nO QUE ACONTECEU\nO mapa\nsumiu\n\nO APP E O COMPUTADOR\nx'
  })
  await whole(`${id(1)}.report`)
  expect(asked).toEqual([])

  pc.isOnline = false
  const [found] = await open().mine()
  expect(found).toMatchObject({ number: id(1), state: 'queued', start: 'O mapa sumiu' })
  // In the list for good: the next time it is the same one.
  expect(await open().mine()).toEqual([found])
  pc.isOnline = true
  const later = open()
  await later.tick()
  await later.tick()
  await open().tick()
  expect(texts()).toHaveLength(1)
  expect(asked.filter(({ url }) => url === '/relato')).toHaveLength(1)
  // Its old secret died with the app. The new one opens the answer.
  kept.states.set(id(1), '{"seen":true,"fixed":null,"answer":"Achado"}')
  pc.now += 7 * HOUR
  expect(await open().look()).toMatchObject([{ state: 'answered', answer: 'Achado' }])
  expect(await files()).toEqual(['list.json'])
})

it('lets the person give up on one it found again', async () => {
  void open(undefined, dyingAt('save')).press(report(1))
  await whole(`${id(1)}.report`)
  pc.isOnline = false
  const desk = open()
  await desk.mine()
  expect(await desk.cancel(id(1))).toBe(true)
  pc.isOnline = true
  await open().tick()
  expect(asked).toEqual([])
  expect(await files()).toEqual(['list.json'])
})

it('finds one whose file was whole and had no name yet, and clears half of one', async () => {
  void open(undefined, dyingAt('save')).press(report(1))
  await whole(`${id(1)}.report`)
  const at = (name: string): string => path.join(folder, 'poe2-reports', name)
  const bytes = await readFile(at(`${id(1)}.report`))
  await rename(at(`${id(1)}.report`), at(`${id(1)}.tmp`))
  await writeFile(at(`${id(2)}.tmp`), bytes.subarray(0, 200))
  await open().tick()
  expect(texts()).toEqual(['O texto inteiro 1'])
  expect(await files()).toEqual(['list.json'])
})

it('never brings back one that arrived, nor one the person gave up on', async () => {
  void open(undefined, dyingAt('drop')).press(report(1))
  await vi.waitFor(async () => {
    expect(await readFile(path.join(folder, 'poe2-reports', 'list.json'), 'utf8')).toContain(
      '"queue":null'
    )
  })
  expect(await files()).toContain(`${id(1)}.report`)
  await open().tick()
  expect(asked.filter(({ url }) => url === '/relato')).toHaveLength(1)
  expect(await files()).toEqual(['list.json'])

  const away = open(await nowhere(), dyingAt('drop'))
  await away.press(report(2))
  void away.cancel(id(2))
  await vi.waitFor(async () => expect(await open().mine()).toHaveLength(1))
  await open().tick()
  expect(texts()).toEqual(['O texto inteiro 1'])
  expect(await files()).toEqual(['list.json'])
})
