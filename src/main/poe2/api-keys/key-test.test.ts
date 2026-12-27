import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { KEY_PROVIDERS } from '../../../shared/poe2/api-keys/providers'
import { testKey } from './key-test'
import { OFFICIAL_ADDRESSES } from './official-addresses'
import { PRETEND_KEYS } from './pretend-keys.test-support'

let company: Server
let local = ''
let reply: { status: number; body: string; afterMs?: number; headers?: Record<string, string> }
let visits: string[] = []

beforeAll(async () => {
  company = createServer((request, response) => {
    visits.push(request.url ?? '')
    setTimeout(
      () => response.writeHead(reply.status, reply.headers).end(reply.body),
      reply.afterMs ?? 0
    )
  })
  await new Promise<void>((resolve) => company.listen(0, '127.0.0.1', resolve))
  local = `http://127.0.0.1:${(company.address() as AddressInfo).port}`
})
afterAll(() => company.close())

/** The real question, carried to the stand-in instead of the address it was sent to. */
async function ask(provider: (typeof KEY_PROVIDERS)[number], timeoutMs = 5_000) {
  visits = []
  const addresses: string[] = []
  const said = await testKey({
    provider,
    key: PRETEND_KEYS[provider],
    model: 'pretend',
    timeoutMs,
    fetch: (url, init) => {
      addresses.push(url)
      return fetch(local + new URL(url).pathname, init)
    }
  })
  return { said, addresses }
}

it.each([
  [200, '{"choices":[]}', 'works'],
  [200, '{"error":{"message":"x","code":402}}', 'noCredit'],
  [401, '{"error":{"message":"Authentication Fails"}}', 'wrongKey'],
  [400, '{"error":{"message":"API key not valid. Please pass a valid API key."}}', 'wrongKey'],
  [402, '{"error":{"message":"Insufficient Balance"}}', 'noCredit'],
  [429, '{"error":{"message":"Too many requests"}}', 'limit'],
  [404, '{}', 'noModel'],
  [503, '{}', 'busy']
])('reads %i %s as %s', async (status, body, meaning) => {
  reply = { status, body }
  expect((await ask('deepseek')).said).toBe(meaning)
})

it.each(KEY_PROVIDERS)(
  '%s: asks once, at the official address, with no key in it',
  async (provider) => {
    reply = { status: 200, body: '{}' }
    const { addresses } = await ask(provider)
    expect(addresses).toHaveLength(1)
    expect(addresses[0]!.startsWith(`${OFFICIAL_ADDRESSES[provider]}/`)).toBe(true)
    expect(addresses[0]).not.toContain(PRETEND_KEYS[provider])
  }
)

it('never follows the company to another address', async () => {
  reply = { status: 307, body: '', headers: { location: `${local}/elsewhere` } }
  expect((await ask('deepseek')).said).toBe('offline')
  expect(visits).not.toContain('/elsewhere')
})

it('gives up on an answer that does not come', async () => {
  reply = { status: 200, body: '{}', afterMs: 1_000 }
  expect((await ask('deepseek', 100)).said).toBe('slow')
})
