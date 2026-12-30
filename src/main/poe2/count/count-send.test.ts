import { createServer, type IncomingMessage } from 'node:http'
import { afterEach, expect, it } from 'vitest'
import { countAddressOf, sendPing, type CopyFacts } from './count-send'

const REAL = 'https://count.test/aberto'
const PERSON: CopyFacts = {
  isPackaged: true,
  isTestCopy: false,
  isInstalled: true,
  hasUsualData: true,
  isDriven: false,
  env: {}
}
const pretend = { POE2_PRETEND_COUNT: 'http://127.0.0.1:8787/aberto' }

let close = (): void => {}
afterEach(() => close())

async function serve(status: number, body: string, headers = {}) {
  const got: { request: IncomingMessage; body: string }[] = []
  const server = createServer((request, response) => {
    let text = ''
    request.on('data', (part) => (text += part))
    request.on('end', () => {
      got.push({ request, body: text })
      response.writeHead(status, headers).end(body)
    })
  })
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  close = () => void server.close()
  const { port } = Object(server.address())
  return { got, address: `http://127.0.0.1:${port}/aberto` }
}
const PING = { id: '3f0c2f6e-6d0a-4c56-9a3e-0b1f6f1f2a10', version: '0.5.0' }
const send = (address: string): Promise<number | null> =>
  sendPing(address, PING, new AbortController().signal)

it('counts only the app a person installed', () => {
  expect(countAddressOf(PERSON, REAL)).toBe(REAL)
  const others: Partial<CopyFacts>[] = [
    { isPackaged: false },
    { isTestCopy: true },
    { isInstalled: false },
    { hasUsualData: false },
    { isDriven: true },
    { env: { CI: 'true' } },
    { env: { GITHUB_ACTIONS: 'true' } },
    { env: { ORCA_BACKGROUND_LAUNCH: '1' } }
  ]
  for (const other of others) {
    expect(countAddressOf({ ...PERSON, ...other }, REAL), JSON.stringify(other)).toBeNull()
  }
  for (const address of ['', 'http://count.test/', 'https://a:b@count.test/', 'nowhere']) {
    expect(countAddressOf(PERSON, address), address).toBeNull()
  }
})

it('takes a pretend service only of this PC, and never in the app people have', () => {
  expect(countAddressOf({ ...PERSON, env: pretend }, REAL)).toBe(REAL)
  expect(countAddressOf({ ...PERSON, isPackaged: false, env: pretend }, REAL)).toBe(
    pretend.POE2_PRETEND_COUNT
  )
  const other = { POE2_PRETEND_COUNT: 'http://127.0.0.1.count.test/' }
  expect(countAddressOf({ ...PERSON, isTestCopy: true, env: other }, REAL)).toBeNull()
})

it('sends the drawn number and the version, and nothing else of the person or the PC', async () => {
  const { got, address } = await serve(200, '{"ok":true,"again":15}')
  expect(await send(address)).toBe(15)
  const { request, body } = got[0]!
  expect([request.method, request.url]).toEqual(['POST', '/aberto'])
  expect(body).toBe(`{"id":"${PING.id}","version":"0.5.0"}`)
  const { host, 'content-length': length, ...headers } = request.headers
  expect([host, length]).toEqual([new URL(address).host, String(body.length)])
  expect(headers).toEqual({
    'content-type': 'application/x-path-of-newbie-open',
    'user-agent': 'PathOfNewbie',
    connection: 'close'
  })
})

it('is never asked to hurry, and takes any strange answer as not counted', async () => {
  const answers: [number, string, number | null][] = [
    [200, '{"ok":true,"again":0}', 15],
    [200, '{"ok":true,"again":99999}', 1440],
    [200, '{"ok":true}', 15],
    [200, '{"ok":false}', null],
    [200, '<html>', null],
    [200, ' '.repeat(5000), null],
    [429, '{"ok":true,"again":15}', null]
  ]
  for (const [status, body, expected] of answers) {
    const { address } = await serve(status, body)
    expect(await send(address), body.trim()).toBe(expected)
    close()
  }
  const { got, address } = await serve(302, '', { Location: '/elsewhere' })
  expect(await send(address)).toBeNull()
  expect(got).toHaveLength(1)
  expect(await send('http://127.0.0.1:1/aberto')).toBeNull()
})

it('turned off with no answer yet, closes the connection and opens no other', async () => {
  let opened = 0
  let closed = (): void => {}
  const isClosed = new Promise<void>((done) => (closed = done))
  const server = createServer(() => stop.abort())
  server.on('connection', (socket) => {
    opened += 1
    socket.on('close', closed)
  })
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  close = () => void server.close()
  const stop = new AbortController()
  const { port } = Object(server.address())
  expect(await sendPing(`http://127.0.0.1:${port}/aberto`, PING, stop.signal)).toBeNull()
  await isClosed
  await new Promise((done) => setTimeout(done, 300))
  expect(opened).toBe(1)
})
