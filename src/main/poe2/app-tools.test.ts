import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { MOST_TOOL_MS } from './app-tools'
import { setFilterTools } from './filter-tools/filter-tools-door'
import { claudeGameFilesServer } from './game-files/mcp-answers'

beforeEach(() => {
  vi.useFakeTimers()
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  setFilterTools(null)
  vi.useRealTimers()
  vi.restoreAllMocks()
})

/** What Claude's own program gets back for one call of a tool; nothing while it still waits. */
async function claudeCalls(): Promise<unknown[]> {
  const got: unknown[] = []
  const transport = {
    start: async () => {},
    close: async () => {},
    send: async (message: unknown) => void got.push(message)
  } as Parameters<ReturnType<typeof claudeGameFilesServer>['instance']['connect']>[0]
  await claudeGameFilesServer('chat').instance.connect(transport)
  transport.onmessage?.({
    jsonrpc: '2.0',
    id: 7,
    method: 'tools/call',
    params: { name: 'set_loot_filter', arguments: {} }
  })
  await vi.advanceTimersByTimeAsync(0)
  return got
}

const NOT_DONE = {
  jsonrpc: '2.0',
  id: 7,
  result: { isError: true, content: [{ type: 'text', text: expect.any(String) }] }
}

it('answers Claude when a tool of the app breaks: without it, it waits forever', async () => {
  setFilterTools(async () => {
    throw new Error('the file is held')
  })
  expect(await claudeCalls()).toEqual([NOT_DONE])
})

it('answers Claude when a tool of the app never comes back', async () => {
  setFilterTools(() => new Promise(() => {}))
  const got = await claudeCalls()
  expect(got).toEqual([])
  await vi.advanceTimersByTimeAsync(MOST_TOOL_MS)
  expect(got).toEqual([NOT_DONE])
})
