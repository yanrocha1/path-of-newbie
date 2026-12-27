import type net from 'node:net'
import type { AddressInfo, Socket } from 'node:net'
import { once } from 'node:events'
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest'

const SITE = '203.0.113.5'
const ROUTER = '192.168.50.1'
const HOME = '2804:14c:1:4200:aaaa::1'

/** Where the made-up addresses really are: two servers of this computer. */
const places = new Map<string, number>()
let landsOn: string | null = null
/** The ways out opened, so a test can make one fall. */
const opened: net.Server[] = []

vi.mock('node:net', async (original) => {
  const real = await original<typeof net>()
  const connect = (options: net.TcpNetConnectOpts): Socket => {
    // With many addresses Node tries them in the order the lookup gives.
    let host = String(options.host)
    options.lookup?.(host, { all: true }, (_error, found) => {
      host = (found as { address: string }[])[0]?.address ?? host
    })
    const socket = real.connect({ host: '127.0.0.1', port: places.get(host) ?? 1 })
    Object.defineProperty(socket, 'remoteAddress', { value: landsOn ?? host })
    return socket
  }
  const createServer = ((...given: Parameters<typeof net.createServer>) => {
    const server = real.createServer(...given)
    opened.push(server)
    return server
  }) as typeof net.createServer
  return { ...real, default: { ...real, connect, createServer }, connect, createServer }
})
vi.mock('node:os', async (original) => ({
  ...(await original<object>()),
  networkInterfaces: () => ({ casa: [{ address: '203.0.113.77' }, { address: HOME }] })
}))

const { openWayOut } = await import('./web-way-out')
const real = await vi.importActual<typeof net>('node:net')

const reached: string[] = []
const servers = [SITE, ROUTER].map((address) => {
  const server = real.createServer((socket) => {
    reached.push(address)
    socket.on('error', () => undefined)
    socket.on('data', (data) => socket.end(`${address} read ${data.length}`))
  })
  return { address, server }
})
let port = 0
let answers: (string[] | null)[] = []

beforeAll(async () => {
  for (const { address, server } of servers) {
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    places.set(address, (server.address() as AddressInfo).port)
  }
  const way = await openWayOut(async () => {
    const answer = answers.length > 1 ? answers.shift() : answers[0]
    if (!answer) {
      throw new Error('ERR_NAME_NOT_RESOLVED')
    }
    return answer
  })
  port = way.port
})
afterAll(() => servers.forEach(({ server }) => server.close()))
beforeEach(() => {
  reached.length = 0
  landsOn = null
})

/** What Chromium does: greets, names the site, and sends its bytes only after the yes. */
async function visit(host: string): Promise<{ code: number; text: string }> {
  const socket = real.connect(port, '127.0.0.1')
  const got: Buffer[] = []
  let sent = false
  socket.on('error', () => undefined)
  socket.on('data', (chunk) => {
    got.push(chunk)
    const all = Buffer.concat(got)
    if (!sent && all.length >= 12) {
      sent = true
      if (all[3] === 0) {
        socket.write('POST /reboot')
      }
    }
  })
  socket.write(Buffer.from([5, 1, 0]))
  const name = Buffer.from(host)
  socket.write(Buffer.concat([Buffer.from([5, 1, 0, 3, name.length]), name, Buffer.from([0, 80])]))
  await once(socket, 'close')
  const all = Buffer.concat(got)
  return { code: all[3], text: all.subarray(12).toString() }
}

it('carries a page to the address it checked', async () => {
  answers = [[SITE]]
  expect(await visit('site.com')).toEqual({ code: 0, text: `${SITE} read 12` })
})

it('stops a site that answers the internet first and the home network next', async () => {
  answers = [[SITE], [ROUTER]]
  expect((await visit('armadilha.com')).code).toBe(0)
  expect(await visit('armadilha.com')).toEqual({ code: 2, text: '' })
  expect(reached).toEqual([SITE])
})

it('stops a site whose first lookup fails, and the next one too', async () => {
  answers = [null, [ROUTER]]
  expect((await visit('armadilha.com')).code).toBe(4)
  expect((await visit('armadilha.com')).code).toBe(2)
  expect(reached).toEqual([])
})

it.each([
  ['one inner address among others', [SITE, ROUTER], 2],
  ['this computer', ['127.0.0.1'], 2],
  ['this computer, in IPv6', ['::1'], 2],
  ['the public address of this computer', ['203.0.113.77'], 2],
  ['the public IPv6 of this computer', [HOME], 2],
  ['another device of the home, with a public IPv6', ['2804:14c:1:42ff::9'], 2],
  ['nothing', [], 4]
])('refuses a name that leads to %s', async (_what, addresses, code) => {
  answers = [addresses]
  expect((await visit('site.com')).code).toBe(code)
  expect(reached).toEqual([])
})

it.each(['127.0.0.1', '192.168.50.1', '::1', 'localhost', 'roteador.lan', '203.0.113.77'])(
  'refuses %s written as it is',
  async (host) => {
    answers = [[SITE]]
    expect((await visit(host)).code).toBe(2)
  }
)

it('sends nothing when the connection lands on another address', async () => {
  answers = [[SITE]]
  landsOn = ROUTER
  expect((await visit('site.com')).code).toBe(5)
})

it('carries a site of many addresses', async () => {
  answers = [[SITE, '203.0.113.6']]
  expect((await visit('site.com')).code).toBe(0)
})

it('lets go of who connects and stays silent, and of nobody else', async () => {
  const { port: strict } = await openWayOut(async () => [SITE], { askLimitMs: 60 })
  const silent = real.connect(strict, '127.0.0.1')
  await once(silent, 'close')
  const asked = real.connect(strict, '127.0.0.1')
  asked.on('error', () => undefined)
  asked.write(Buffer.from([5, 1, 0]))
  asked.write(Buffer.from([5, 1, 0, 3, 5, ...Buffer.from('a.com'), 0, 80]))
  await new Promise((resolve) => setTimeout(resolve, 200))
  expect(asked.destroyed).toBe(false)
  asked.destroy()
})

it('says it fell at once, even with a connection still alive', async () => {
  const way = await openWayOut(async () => [SITE])
  const alive = real.connect(way.port, '127.0.0.1')
  await once(alive, 'connect')
  expect(way.isOpen()).toBe(true)
  opened.at(-1)?.close()
  expect(way.isOpen()).toBe(false)
  expect(alive.destroyed).toBe(false)
  alive.destroy()
})

it('answers nobody but Chromium', async () => {
  const socket = real.connect(port, '127.0.0.1')
  const heard = vi.fn()
  socket.on('error', () => undefined).on('data', heard)
  socket.write('GET / HTTP/1.1\r\nHost: 127.0.0.1\r\n\r\n')
  await once(socket, 'close')
  expect(heard).not.toHaveBeenCalled()
})
