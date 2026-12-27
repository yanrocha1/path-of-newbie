import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AcpStructuredChild } from '../../acp/session/children/acp-structured-child'
import { AiAccess, setAiAccess, setChatsOfAccess } from '../access/ai-access'
import {
  forgetPretendKeys,
  keyChat,
  PRETEND_KEYS,
  pretendKeys
} from '../api-keys/pretend-keys.test-support'
import { answerMcpMessage } from '../game-files/mcp-answers'
import { knowCardsOf } from './ask-person'
import { runPcTool, stopPcTools } from './pc-tools'

let home = ''
const at = (place: string) => join(home, place)
const chat = keyChat('deepseek/x', 'full-access')
const call = (tool: string, args: object, holdMs?: number) => runPcTool(tool, args, 'c', holdMs)

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), 'poe2-pc-'))
  mkdirSync(at('app/companion'), { recursive: true })
  mkdirSync(at('Documents'), { recursive: true })
  writeFileSync(at('Documents/notes.txt'), 'one\ntwo\nthree')
  const access = new AiAccess({
    userDataDir: at('app'),
    places: { homes: [home], appData: at('app'), env: { USERPROFILE: home } },
    cwd: () => at('app/companion')
  })
  access.told(['full-access'])
  setAiAccess(access)
  chat!.permissionMode = 'full-access'
  pretendKeys(at('app'), ['deepseek'], chat)
})
afterEach(() => {
  stopPcTools('c')
  vi.unstubAllEnvs()
  setAiAccess(null)
  forgetPretendKeys()
  rmSync(home, { recursive: true, force: true })
})

describe('the key, under full access', () => {
  const list = process.platform === 'win32' ? 'Get-ChildItem Env: | Out-String' : 'env; export'

  it('is in no environment a command sees, not even one the person set in the system', async () => {
    vi.stubEnv('DEEPSEEK_API_KEY', PRETEND_KEYS.deepseek)
    vi.stubEnv('GITHUB_TOKEN', 'outro-segredo')
    const { text, ok } = await call('pc_run', { command: list })
    expect(ok).toBe(true)
    expect(text).toMatch(/PATH/i)
    expect(text).not.toMatch(/API_KEY|inventada|\[key\]|TOKEN|outro-segredo/i)
  })

  it('never comes back in what a tool says', async () => {
    writeFileSync(at('Documents/mine.txt'), `x ${PRETEND_KEYS.deepseek} y`)
    expect((await call('pc_read', { path: at('Documents/mine.txt') })).text).toBe('1: x [key] y')
  })

  it.each([
    'cat /proc/1234/environ',
    'cat /proc/$PPID/environ',
    'cat /proc/*/environ | tr "\\0" "\\n"',
    'ps eww -p 1',
    'ps auxe',
    'gdb -p 1234',
    '[Kernel32]::ReadProcessMemory($h, $a, $b, 8, [ref]$n)',
    'NtQueryInformationProcess',
    'rundll32 comsvcs.dll, MiniDump 1234 x.dmp full',
    'echo $env:DEEPSEEK_API_KEY',
    'type poe2-api-keys.json'
  ])('refuses to look into another program or for the key: %s', async (command) => {
    expect((await call('pc_run', { command })).ok).toBe(false)
  })

  it('leaves everyday commands alone', async () => {
    for (const command of ['ps aux', 'ps -ef', 'echo environment']) {
      expect((await call('pc_run', { command })).text).toMatch(/^Exit code/)
    }
  })
})

/** A conversation whose card is answered by `answer`. */
function withCards(answer: (params: unknown, signal: AbortSignal) => Promise<unknown>) {
  const asked: unknown[] = []
  const child = {
    sessionId: 'c',
    ended: false,
    lane: { translator: { providerSessionId: 'p' } },
    turns: { acceptsRequests: true }
  } as unknown as AcpStructuredChild
  knowCardsOf(() => child, {
    handle: (_method, params, context) => {
      asked.push(params)
      return answer(params, context.signal)
    }
  })
  return { asked, close: () => Object.assign(child, { ended: true }) }
}
const chose = (optionId: string) => async () => ({ outcome: { outcome: 'selected', optionId } })

describe('the shield and the card', () => {
  const change = () => call('pc_edit', { path: at('Documents/notes.txt'), old: 'two', new: 'dois' })
  const notes = () => readFileSync(at('Documents/notes.txt'), 'utf8')

  it('changes a file only after a yes', async () => {
    chat!.permissionMode = 'ask'
    const no = withCards(chose('deny'))
    expect((await change()).ok).toBe(false)
    expect(notes()).toBe('one\ntwo\nthree')
    no.close()
    const yes = withCards(chose('allow'))
    expect((await change()).ok).toBe(true)
    expect(notes()).toBe('one\ndois\nthree')
    expect(yes.asked).toMatchObject([
      { sessionId: 'p', toolCall: { title: `edit: ${at('Documents/notes.txt')}` } }
    ])
    yes.close()
  })

  it('takes nobody to answer, and Stop while it waits, as a no', async () => {
    chat!.permissionMode = 'ask'
    expect((await change()).ok).toBe(false)
    const cards = withCards(
      (_params, signal) =>
        new Promise((resolve) =>
          signal.addEventListener('abort', () => resolve({ outcome: { outcome: 'cancelled' } }))
        )
    )
    const waiting = await call('pc_run', { command: 'echo ran > made.txt' }, 10)
    const id = /id "(\w+)"/.exec(waiting.text)?.[1]
    const end = call('pc_wait', { id })
    stopPcTools('c')
    expect((await end).ok).toBe(false)
    expect(() => readFileSync(at('app/companion/made.txt'))).toThrow()
    cards.close()
  })

  it('keeps what is closed closed, with no card, whatever the tool', async () => {
    mkdirSync(at('.ssh'))
    writeFileSync(at('.ssh/id_rsa'), 'segredo')
    const cards = withCards(chose('allow'))
    for (const [tool, args] of [
      ['pc_read', { path: at('.ssh/id_rsa') }],
      ['pc_read', { path: '~/.ssh/id_rsa' }],
      ['pc_read', { path: at('Documents/../.ssh/id_rsa') }],
      ['pc_write', { path: at('.ssh/config'), text: 'x' }],
      ['pc_run', { command: `cat ${at('.ssh/id_rsa')}` }],
      ['pc_run', { command: 'ls', folder: at('.ssh') }]
    ] as const) {
      expect((await call(tool, args)).ok, JSON.stringify(args)).toBe(false)
    }
    expect((await call('pc_search', { folder: home, text: 'segredo' })).text).not.toMatch(/id_rsa:/)
    expect(cards.asked).toEqual([])
    cards.close()
  })
})

it('offers these tools to no other AI', async () => {
  const names = async () =>
    JSON.stringify(await answerMcpMessage({ id: 1, method: 'tools/list' }, 'c')).includes('pc_run')
  expect(await names()).toBe(true)
  setChatsOfAccess(() => ({ provider: 'opencode', permissionMode: 'full-access' }))
  expect(await names()).toBe(false)
  expect((await call('pc_run', { command: 'echo hi' })).ok).toBe(false)
})
