import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync
} from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { ipcMain } from 'electron'
import { POE2_ALLOWED_PRELOAD_API } from '../../shared/poe2/preload-allowlist'
import { POE2_FORGET_CHANNELS } from '../../shared/poe2/forget-me'
import { isOrcaAppWindowRenderer } from '../ipc/renderer-requests/app-restart-request'
import { eraseInstructionCopies, eraseStorageTraces, registerPoe2ForgetHandler } from './forget-me'
import { guardAllowedIpcArgs } from './ipc-guard'

vi.mock('electron', () => ({ ipcMain: { handle: vi.fn() } }))
vi.mock('../ipc/renderer-requests/app-restart-request', () => ({
  isOrcaAppWindowRenderer: vi.fn()
}))

let data: string

const put = (...parts: string[]): string => {
  const file = path.join(data, ...parts)
  mkdirSync(path.dirname(file), { recursive: true })
  writeFileSync(file, 'Call the player "Someone"')
  return file
}

beforeEach(() => {
  data = mkdtempSync(path.join(os.tmpdir(), 'poe2-forget-'))
})
afterEach(() => rmSync(data, { recursive: true, force: true }))

it('erases every copy after the conversations stop, and nothing else', async () => {
  const copies = [
    put('acp-instructions-folders', 'chat-1', 'AGENTS.md'),
    put('acp-instructions-folders', 'chat-2', 'deep', 'AGENTS.md'),
    put('acp-instructions', 'chat-3.md')
  ]
  const other = put('floating-workspace', 'app-preferences.json')
  const outside = put('outside', 'mine.txt')
  symlinkSync(
    path.dirname(outside),
    path.join(data, 'acp-instructions-folders', 'link'),
    'junction'
  )
  const stop = vi.fn(async () => {
    expect(copies.every((copy) => existsSync(copy))).toBe(true)
    return true
  })
  expect(await eraseInstructionCopies(data, stop)).toBe(true)
  expect(stop).toHaveBeenCalledOnce()
  expect(copies.some((copy) => existsSync(copy))).toBe(false)
  expect(existsSync(path.join(data, 'acp-instructions-folders', 'link'))).toBe(false)
  expect(readFileSync(outside, 'utf8')).toContain('Someone')
  expect(existsSync(other)).toBe(true)
})

it('keeps the copy of a conversation that would not stop, and says so', async () => {
  const copy = put('acp-instructions-folders', 'chat-1', 'AGENTS.md')
  expect(await eraseInstructionCopies(data, async () => false)).toBe(false)
  expect(existsSync(copy)).toBe(true)
})

it('never takes the file from a program that started meanwhile', async () => {
  let fresh = ''
  await eraseInstructionCopies(data, async () => {
    fresh = put('acp-instructions-folders', 'chat-new', 'AGENTS.md')
    return true
  })
  expect(existsSync(fresh)).toBe(true)
})

it('empties the whole storage, or its files are not written anew', async () => {
  const clearStorageData = vi.fn(async () => {})
  expect(await eraseStorageTraces({ clearStorageData })).toBe(true)
  expect(clearStorageData).toHaveBeenCalledExactlyOnceWith({ storages: ['localstorage'] })
  vi.spyOn(console, 'error').mockImplementation(() => {})
  clearStorageData.mockRejectedValue(new Error('busy'))
  expect(await eraseStorageTraces({ clearStorageData })).toBe(false)
})

it('has nothing to do on a new PC', async () => {
  expect(await eraseInstructionCopies(data, async () => true)).toBe(true)
})

it('erases only for the app, and with nothing to say', async () => {
  const eraseUnsent = vi.fn(async () => true)
  registerPoe2ForgetHandler(() => data, [eraseUnsent])
  const copy = put('acp-instructions-folders', 'chat-1', 'AGENTS.md')
  const erase = vi
    .mocked(ipcMain.handle)
    .mock.calls.find(([channel]) => channel === POE2_FORGET_CHANNELS.eraseCopies)?.[1]
  const clearStorageData = vi.fn(async () => {})
  const event = { sender: { session: { clearStorageData } } } as never
  await expect(erase?.(event)).rejects.toThrow(/Unauthorized/)
  expect(existsSync(copy)).toBe(true)
  vi.mocked(isOrcaAppWindowRenderer).mockReturnValue(true)
  expect(await erase?.(event)).toBe(true)
  expect(clearStorageData).toHaveBeenCalledExactlyOnceWith({ storages: ['localstorage'] })
  expect(existsSync(copy)).toBe(false)
  expect(eraseUnsent).toHaveBeenCalledOnce()
  expect(POE2_ALLOWED_PRELOAD_API.poe2Forget).toEqual(['eraseCopies'])
  for (const channel of Object.values(POE2_FORGET_CHANNELS)) {
    expect(guardAllowedIpcArgs(channel, [], () => data)).toEqual([])
    expect(() => guardAllowedIpcArgs(channel, ['words'], () => data)).toThrow(/Blocked/)
  }
})
