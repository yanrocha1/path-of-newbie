import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'

export type PretendAsk = {
  readonly method: string
  readonly path: string
  readonly headers: IncomingMessage['headers']
  readonly body: unknown
}
export type Reply = {
  readonly status?: number
  readonly headers?: Readonly<Record<string, string>>
  /** An object goes as JSON, and text as it is. */
  readonly body?: unknown
  /** Sends the headers and never the rest. */
  readonly hangs?: boolean
}

/** As the site writes its limits: so many in so many seconds, or so many seconds out. */
export const limitHeaders = (
  policy: 'search' | 'fetch',
  state: string,
  limit = '5:10:60,15:60:300,30:300:1800'
): Record<string, string> => ({
  'X-Rate-Limit-Policy': `trade-${policy}-request-limit`,
  'X-Rate-Limit-Rules': 'Ip',
  'X-Rate-Limit-Ip': limit,
  'X-Rate-Limit-Ip-State': state
})

let sellers = 0

export const ad = (
  amount: number,
  currency: string,
  instant = true,
  seller = `Pretend#${(sellers += 1)}`
): object => ({
  id: 'f'.repeat(64),
  listing: {
    method: 'psapi',
    indexed: '2030-01-01T00:00:00Z',
    ...(instant ? { fee: 900, hideout_token: 'pretend' } : { whisper: '@Pretend hi' }),
    account: { name: seller },
    price: { type: '~b/o', amount, currency }
  },
  item: { name: 'Pretend', typeLine: 'Pretend Ring' }
})

export const found = (many: number, total = many): Reply => ({
  headers: limitHeaders('search', '1:10:0,1:60:0,1:300:0'),
  body: {
    id: 'PretendSearch',
    complexity: 5,
    total,
    result: Array.from({ length: many }, (_, at) => String(at).padStart(64, 'a'))
  }
})
export const read = (...ads: unknown[]): Reply => ({
  headers: limitHeaders('fetch', '1:4:0', '12:4:60'),
  body: { result: ads }
})

/** A trade site of this same PC, in the format of the real one, that answers what the test put there. */
export async function openPretendSite() {
  const asked: PretendAsk[] = []
  type Answers = Reply | ((asked: PretendAsk) => Reply)
  const replies: { search: Answers; fetch: Answers } = { search: found(0), fetch: read() }
  let together = 0
  let most = 0
  const answer = async (request: IncomingMessage, response: ServerResponse): Promise<void> => {
    together += 1
    most = Math.max(most, together)
    const chunks: Buffer[] = []
    for await (const chunk of request) {
      chunks.push(chunk as Buffer)
    }
    const text = Buffer.concat(chunks).toString('utf8')
    const { method = '', url: path = '', headers } = request
    const now: PretendAsk = { method, path, headers, body: text ? JSON.parse(text) : null }
    asked.push(now)
    const reply = replies[path.includes('/fetch/') ? 'fetch' : 'search']
    const {
      status = 200,
      headers: more,
      body = {},
      hangs = false
    } = typeof reply === 'function' ? reply(now) : reply
    const isText = typeof body === 'string'
    response.writeHead(status, { 'Content-Type': 'application/json', ...more })
    together -= 1
    if (hangs) {
      response.write('{')
      return
    }
    response.end(isText ? body : JSON.stringify(body))
  }
  const server = createServer((request, response) => void answer(request, response))
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  return {
    address: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    asked,
    replies,
    mostTogether: () => most,
    close: () =>
      new Promise<void>((done) => {
        server.close(() => done())
        server.closeAllConnections()
      })
  }
}
