import { request } from 'node:http'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { APP_TOOLS } from '../../../shared/poe2/app-tools'
import { DOCUMENT_LIMITS } from '../../../shared/poe2/documents'
import { setGameFiles, type GameFiles } from './game-files'
import { openOpenCodeDoor, type OpenCodeDoor } from './opencode-door'

let door: OpenCodeDoor
const run = vi.fn(async () => ({ text: 'fine', ok: true }))

beforeEach(async () => {
  setGameFiles({ run } as unknown as GameFiles)
  door = await openOpenCodeDoor('chat-1')
})
afterEach(() => {
  door.close()
  setGameFiles(null)
  run.mockClear()
})

type Knock = { method?: string; path?: string; headers?: Record<string, string>; body?: string }

/** Plain `http`, since `fetch` does not let a test choose Host. */
function knock({ method = 'POST', path = '/', headers = {}, body = '' }: Knock) {
  const url = new URL(door.server.url)
  return new Promise<{ status: number; text: string }>((resolve, reject) => {
    const call = request(
      {
        host: url.hostname,
        port: url.port,
        path,
        method,
        headers: { authorization: door.server.headers[0]!.value, ...headers }
      },
      (response) => {
        let text = ''
        response.on('data', (part) => (text += String(part)))
        response.on('end', () => resolve({ status: response.statusCode!, text }))
      }
    )
    call.on('error', reject)
    call.end(body)
  })
}
const message = (method: string, params?: unknown): string =>
  JSON.stringify({ jsonrpc: '2.0', id: 1, method, params })

it('serves the tools of the app to whoever has the password', async () => {
  const list = JSON.parse((await knock({ body: message('tools/list') })).text)
  expect(list.result.tools.map((tool: { name: string }) => tool.name)).toEqual([...APP_TOOLS])
  const called = await knock({
    body: message('tools/call', { name: 'read_file', arguments: { file: 'a' } })
  })
  expect(JSON.parse(called.text).result).toEqual({
    content: [{ type: 'text', text: 'fine' }],
    isError: false
  })
  expect(run).toHaveBeenCalledWith('read_file', { file: 'a' }, 'chat-1')
})

it('is only on this PC and turns everyone else away', async () => {
  expect(door.server.url).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/$/)
  const body = message('tools/call', { name: 'list_files' })
  const refused: [Knock, number][] = [
    [{ body, headers: { authorization: '' } }, 403],
    [{ body, headers: { authorization: `Bearer ${'0'.repeat(64)}` } }, 403],
    [{ body, headers: { origin: 'http://127.0.0.1' } }, 403],
    [{ body, headers: { host: 'evil.example' } }, 403],
    [{ method: 'GET' }, 405],
    [{ body, path: '/other' }, 405],
    [{ body: 'x'.repeat(3_000_000) }, 413],
    [{ body: '{' }, 400]
  ]
  for (const [attempt, status] of refused) {
    expect((await knock(attempt)).status).toBe(status)
  }
  expect(run).not.toHaveBeenCalled()
})

it('takes a page of the largest size there can be', async () => {
  const text = '\u00e3"'.repeat(DOCUMENT_LIMITS.text / 2)
  const sent = { body: message('tools/call', { name: 'read_file', arguments: { text } }) }
  expect((await knock(sent)).status).toBe(200)
  expect(run).toHaveBeenCalledWith('read_file', { text }, 'chat-1')
})

it('closes with the program', async () => {
  door.close()
  await expect(knock({ body: message('ping') })).rejects.toThrow()
})
