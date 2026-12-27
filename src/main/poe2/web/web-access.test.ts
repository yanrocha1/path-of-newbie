import { describe, expect, it, vi } from 'vitest'
import {
  POE2_ALLOWED_IPC_HANDLE_CHANNELS,
  POE2_ALLOWED_IPC_ON_CHANNELS
} from '../../../shared/poe2/ipc-allowlist'
import { POE2_ALLOWED_PRELOAD_API } from '../../../shared/poe2/preload-allowlist'
import { POE2_ALLOWED_RUNTIME_RPC_METHODS } from '../../../shared/poe2/rpc-allowlist'
import { WEB_CHANNELS } from '../../../shared/poe2/web'
import { POE2_WINDOWS_CHANNELS } from '../../../shared/poe2/windows/windows-state'
import { guardAllowedIpcArgs, installPoe2IpcGuard } from '../ipc-guard'
import { noteSmallWindow } from '../windows/small-windows'

const ID = '0f8fad5b-d9cb-469f-a165-70867728950e'
const guard = (...args: unknown[]): unknown[] =>
  guardAllowedIpcArgs(WEB_CHANNELS.answer, args, () => 'C:/data')

describe('who reaches the Browser tab', () => {
  it('leaves Orca’s browser, which agents drive, out of every list', () => {
    const channels = [...POE2_ALLOWED_IPC_HANDLE_CHANNELS, ...POE2_ALLOWED_IPC_ON_CHANNELS]
    expect(channels.filter((channel) => /browser|webview|guest|cdp/i.test(channel))).toEqual([])
    expect(
      [...POE2_ALLOWED_RUNTIME_RPC_METHODS].filter((method) => /browser|page|web/i.test(method))
    ).toEqual([])
    expect(POE2_ALLOWED_PRELOAD_API).not.toHaveProperty('browser')
    expect(POE2_ALLOWED_PRELOAD_API.poe2Web).toEqual([
      'answer',
      'forgetSites',
      'pressed',
      'onEvent'
    ])
  })

  it('lets the window ask to forget every site, and say nothing else', () => {
    const forget = (...args: unknown[]): unknown[] =>
      guardAllowedIpcArgs(WEB_CHANNELS.forgetSites, args, () => 'C:/data')
    expect(forget()).toEqual([])
    expect(() => forget('https://a.com')).toThrow(/Blocked/)
    expect(() => forget({ origins: ['https://a.com'] })).toThrow(/Blocked/)
  })

  it('takes only the number of a page that was moved', () => {
    const pressed = (...args: unknown[]): unknown[] =>
      guardAllowedIpcArgs(WEB_CHANNELS.pressed, args, () => 'C:/data')
    expect(pressed(7)).toEqual([7])
    for (const args of [[], [0], [1.5], ['7'], [7, 'https://a.com'], [{ page: 7 }], [null]]) {
      expect(() => pressed(...args)).toThrow(/Blocked/)
    }
  })

  it('takes one id and one of four answers', () => {
    expect(guard(ID, 'yes')).toEqual([ID, 'yes'])
    for (const args of [
      [ID],
      [ID, 'open'],
      ['1', 'yes'],
      [ID, 'yes', 'C:/a.exe'],
      [{ id: ID }, 'yes'],
      [ID, ['yes']]
    ]) {
      expect(() => guard(...args)).toThrow(/Blocked/)
    }
  })

  it('answers no web page, even on an allowed channel', async () => {
    const kept = new Map<string, (...args: unknown[]) => unknown>()
    const ipc = {
      handle: (name: string, run: (...args: unknown[]) => unknown): void =>
        void kept.set(name, run),
      on: vi.fn()
    }
    installPoe2IpcGuard(ipc, () => 'C:/data')
    const read = vi.fn(() => 'text')
    ipc.handle('clipboard:readText', read)
    const call = kept.get('clipboard:readText')
    expect(() => call?.({ sender: { getType: () => 'webview' } })).toThrow(/web pages/)
    expect(read).not.toHaveBeenCalled()
    expect(call?.({ sender: { getType: () => 'window' } })).toBe('text')
  })

  it('answers the second screen and the small window only on their own three channels', () => {
    const kept = new Map<string, (...args: unknown[]) => unknown>()
    const keep = (name: string, run: (...args: unknown[]) => unknown): void =>
      void kept.set(name, run)
    const ipc = { handle: keep, on: keep }
    installPoe2IpcGuard(ipc, () => 'C:/data')
    const run = vi.fn(() => 'done')
    const { look, ask, act, get, publish } = POE2_WINDOWS_CHANNELS
    const own = [look, ask, act]
    const others = ['clipboard:readText', 'poe2-atlas:get-data', get, publish]
    for (const name of [...own, ...others]) {
      ipc.handle(name, run)
    }
    ipc.on('ui:rendererUnresponsiveRecovered', run)
    const small = { getType: () => 'window' }
    noteSmallWindow(small)
    for (const name of own) {
      expect(kept.get(name)?.({ sender: small })).toBe('done')
    }
    run.mockClear()
    const heard = [...kept.keys()].filter((name) => !own.includes(name as never))
    expect(heard.length).toBeGreaterThanOrEqual(others.length)
    for (const name of heard) {
      expect(() => kept.get(name)?.({ sender: small }), name).toThrow(/small windows/)
    }
    expect(run).not.toHaveBeenCalled()
    expect(kept.get('clipboard:readText')?.({ sender: { getType: () => 'window' } })).toBe('done')
  })
})
