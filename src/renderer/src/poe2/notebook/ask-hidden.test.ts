// @vitest-environment happy-dom
import { beforeEach, expect, it, vi } from 'vitest'
import { aiById } from '../ai/ai-registry'
import { loadPreferences, usePoe2Preferences } from '../preferences/preferences-store'
import { askHidden, eraseLearnChats } from './ask-hidden'

let file = '{}'
/** Another program holds the file. */
let isHeld = false
let deleted: string[] = []
let isDeleting = true
let wasNamedAtCreate: boolean | null = null

vi.mock('../chat/use-account', () => ({ checkInstalled: async () => true }))
vi.mock('../windows/shown-chat', () => ({
  localStatusFeed: () => ({ getSnapshot: () => new Map([['hidden-1', { status: 'idle' }]]) })
}))
vi.mock('../chat/read-messages', () => ({
  readMessages: async () => [{ id: '1', from: 'ai', text: 'nothing' }]
}))
vi.mock('@/runtime/native-chat/requests/structured-agent-session-close', () => ({
  closeStructuredAgentSession: async () => undefined
}))
vi.mock('../chat/delete-chat', () => ({
  deleteSession: async (id: string) => {
    if (isDeleting) {
      deleted.push(id)
    }
    return isDeleting
  }
}))
vi.mock('@/lib/agent-session/launch/continuation/structured-agent-launch-settlement', () => ({
  beginStructuredAgentLaunchSettlement: (
    ..._: [unknown, unknown, unknown, { createAfter?: Promise<unknown> }]
  ) => ({
    sessionId: 'hidden-1',
    settlement: (async () => {
      const goes = await (_[3].createAfter ?? true)
      wasNamedAtCreate = file.includes('hidden-1')
      return goes === true
        ? { kind: 'structured', sessionId: 'hidden-1' }
        : { kind: 'cancelled', sessionId: 'hidden-1' }
    })()
  })
}))

beforeEach(async () => {
  file = '{}'
  isHeld = false
  isDeleting = true
  deleted = []
  wasNamedAtCreate = null
  vi.stubGlobal('api', {
    app: { getFloatingTerminalCwd: async () => '/data' },
    fs: {
      readFile: async () => ({ content: file }),
      writeFile: async (written: { filePath: string; content: string }) => {
        if (isHeld && written.content.includes('hidden-1')) {
          throw new Error('EBUSY')
        }
        file = written.content
      }
    }
  })
  await loadPreferences()
  usePoe2Preferences.setState({ learnChats: [] })
})
const ask = () =>
  askHidden({ ai: aiById('claude'), launchOptions: {} }, 'pergunta', new AbortController().signal)

it('opens no hidden conversation before the file names it, and erases it after the answer', async () => {
  expect(await ask()).toBe('nothing')
  expect(wasNamedAtCreate).toBe(true)
  expect(deleted).toEqual(['hidden-1'])
  expect(usePoe2Preferences.getState().learnChats).toEqual([])
})

it('opens none while the file is held, for the next opening would not know it', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  isHeld = true
  await expect(ask()).rejects.toThrow('did not begin')
})

it('erases at the next opening the one that would not go, and hides it until then', async () => {
  isDeleting = false
  await ask()
  expect(usePoe2Preferences.getState().learnChats).toEqual(['hidden-1'])
  await vi.waitFor(() => expect(JSON.parse(file).learnChats).toEqual(['hidden-1']))
  isDeleting = true
  await eraseLearnChats()
  expect(deleted).toEqual(['hidden-1'])
  expect(usePoe2Preferences.getState().learnChats).toEqual([])
})
