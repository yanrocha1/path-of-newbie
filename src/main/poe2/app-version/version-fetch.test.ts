import { createServer, type IncomingHttpHeaders, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { POE2_APP_IDENTITY } from '../../../shared/poe2/app-identity'
import { VERSION_FILE_URL } from '../../../shared/poe2/app-version'
import { fetchVersionFile, versionFileAddress } from './version-fetch'

let server: Server
let address: string
let asked: { url: string; headers: IncomingHttpHeaders }[]
let answer: { status?: number; headers?: Record<string, string>; body?: string }[]

beforeEach(async () => {
  asked = []
  answer = []
  server = createServer((request, response) => {
    asked.push({ url: request.url ?? '', headers: request.headers })
    const { status = 200, headers = {}, body = '{}' } = answer.shift() ?? {}
    response.writeHead(status, { 'Set-Cookie': 'who=you', ...headers }).end(body)
  })
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  address = `http://127.0.0.1:${(server.address() as AddressInfo).port}/file.json`
})
afterEach(() => new Promise((done) => server.close(done)))

it('asks for the file and says nothing of the person, of this PC or of this version', async () => {
  answer = [{ body: 'first' }, { body: 'second' }]
  expect(await fetchVersionFile(address)).toBe('first')
  expect(await fetchVersionFile(address)).toBe('second')
  expect(asked[1]).toEqual(asked[0])
  const { headers, url } = asked[0]!
  expect(url).toBe('/file.json')
  expect(headers['user-agent']).toBe('PathOfNewbie')
  expect(headers.cookie).toBeUndefined()
  expect(headers.referer).toBeUndefined()
  expect(JSON.stringify(headers)).not.toContain(POE2_APP_IDENTITY.version)
  // The installed app's runtime adds these two, the same for everyone; the tests' own does not.
  const ofRuntime = { 'accept-language': '*', 'sec-fetch-mode': 'cors' }
  expect({ ...ofRuntime, ...headers }).toEqual({
    ...ofRuntime,
    accept: 'application/json, text/plain',
    'accept-encoding': expect.any(String),
    connection: 'keep-alive',
    host: new URL(address).host,
    'user-agent': 'PathOfNewbie'
  })
})

it('follows a redirect only inside the same service', async () => {
  answer = [{ status: 302, headers: { Location: '/other.json' } }, { body: 'here' }]
  expect(await fetchVersionFile(address)).toBe('here')
  answer = [{ status: 302, headers: { Location: 'http://localhost:1/other.json' } }]
  await expect(fetchVersionFile(address)).rejects.toThrow('another service')
  answer = Array.from({ length: 5 }, () => ({ status: 302, headers: { Location: '/again' } }))
  await expect(fetchVersionFile(address)).rejects.toThrow('too many times')
})

it('gives up on a large file, declared or not, and on an error', async () => {
  answer = [{ body: 'x'.repeat(17 * 1024) }]
  await expect(fetchVersionFile(address)).rejects.toThrow('too large')
  answer = [{ body: 'x'.repeat(17 * 1024), headers: { 'Transfer-Encoding': 'chunked' } }]
  await expect(fetchVersionFile(address)).rejects.toThrow('too large')
  answer = [{ status: 404 }]
  await expect(fetchVersionFile(address)).rejects.toThrow('404')
})

it('has one address in the installed app, and none in a hidden test copy', () => {
  const pretend = 'http://127.0.0.1:9/file.json'
  const hidden = { ORCA_BACKGROUND_LAUNCH: '1' }
  expect(versionFileAddress(true, {})).toBe(VERSION_FILE_URL)
  expect(versionFileAddress(true, { ...hidden, POE2_PRETEND_VERSION_FILE: pretend })).toBe(
    VERSION_FILE_URL
  )
  expect(versionFileAddress(false, hidden)).toBeNull()
  expect(versionFileAddress(false, { ...hidden, POE2_PRETEND_VERSION_FILE: pretend })).toBe(pretend)
  expect(
    versionFileAddress(false, { POE2_PRETEND_VERSION_FILE: 'https://evil.example/' })
  ).toBeNull()
})
