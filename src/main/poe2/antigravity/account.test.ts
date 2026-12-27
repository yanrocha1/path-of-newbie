import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SignInInProgress } from '../sign-in/sign-in-in-progress'
import { AntigravityAccount } from './account'

vi.mock('../../orca-profiles/profile-storage-paths', () => ({
  getProfileUserDataPath: () => process.env.POE2_TEST_DATA
}))

const LINK =
  'https://accounts.google.com/o/oauth2/auth?response_type=code&state=s1&redirect_uri=https%3A%2F%2Fantigravity.google%2Foauth-callback'

/** Stands for the program: what it is told to do comes in its environment. */
const PROGRAM = `
const fs = require('node:fs')
const args = process.argv.slice(1)
const say = (text) => process.stdout.write(text + '\\n')
const { FAKE_VERSION = '1.6.3', FAKE_LOGIN = 'ok', FAKE_LINK, FAKE_USAGE = '{}' } = process.env
if (args[0] === '--version') { say(FAKE_VERSION) }
else if (args[0] === 'usage') { say(FAKE_USAGE) }
else {
  say('Open this page:')
  say(FAKE_LINK)
  process.stdin.once('data', (code) => {
    if (FAKE_LOGIN !== 'ok' && FAKE_LOGIN !== 'elsewhere') {
      process.stderr.write('Error: ' + FAKE_LOGIN + '\\n')
      process.exit(1)
    }
    if (FAKE_LOGIN === 'ok') {
      const home = args[args.indexOf('--gemini-dir') + 1]
      const data = args[args.indexOf('--app-data-dir') + 1]
      fs.writeFileSync(home + '/' + data + '/antigravity-oauth-token', String(code))
    }
    process.exit(0)
  })
}`

let data = ''
let told: NodeJS.ProcessEnv = {}
let ran: string[][] = []
const opened = vi.fn()
const token = (): string => join(data, 'ai-home/.gemini/antigravity-cli/antigravity-oauth-token')

function account() {
  const signIn = new SignInInProgress('antigravity', {
    open: opened,
    copy: () => {},
    changed: (now) => {
      if (now?.code === 'needed') {
        signIn.sendCode('4/made-up-code')
      }
    }
  })
  const stopChats = vi.fn(async () => {})
  const one = new AntigravityAccount({
    open: async (args) => {
      ran.push([...args])
      return spawn(process.execPath, ['-e', PROGRAM, '--', ...args], {
        env: { ...process.env, FAKE_LINK: LINK, ...told }
      }) as ChildProcessWithoutNullStreams
    },
    signIn,
    proxy: () => undefined,
    stopChats
  })
  return { one, accounts: one.asAccounts(), stopChats }
}

beforeEach(() => {
  data = mkdtempSync(join(tmpdir(), 'poe2-gemini-'))
  told = {}
  ran = []
  opened.mockClear()
  vi.stubEnv('POE2_TEST_DATA', data)
  vi.stubEnv('POE2_OWN_HOUSE', join(data, 'ai-home'))
})
afterEach(() => {
  vi.unstubAllEnvs()
  rmSync(data, { recursive: true, force: true })
})

describe('the Google account of Antigravity', () => {
  it('signs in by the program, on the folder of the app, and leaves when taken out', async () => {
    const { one, accounts, stopChats } = account()
    expect(await accounts.list()).toEqual({ accounts: [], activeId: null })
    await one.signIn()
    expect(ran.at(-1)).toEqual([
      'acp',
      '--login',
      '--gemini-dir',
      join(data, 'ai-home/.gemini'),
      '--app-data-dir',
      'antigravity-cli'
    ])
    const { accounts: saved, activeId } = await accounts.list()
    expect(saved).toMatchObject([{ id: activeId, email: null, needsSignIn: false }])
    await accounts.remove(saved[0]!.id)
    expect(existsSync(token())).toBe(false)
    expect(stopChats).toHaveBeenCalledTimes(2)
    expect(await accounts.list()).toEqual({ accounts: [], activeId: null })
  })

  it.each([
    [{ FAKE_VERSION: '1.5.9' }, 'too old'],
    [{ FAKE_LINK: LINK.replace('accounts.google.com', 'accounts.example.com') }, 'too long'],
    [{ FAKE_LOGIN: 'elsewhere' }, 'did not keep the sign-in in the folder'],
    [{ FAKE_LOGIN: 'invalid_grant' }, 'did not accept that code'],
    [{ FAKE_LOGIN: 'UNSUPPORTED_LOCATION' }, 'not available in this country'],
    [{ FAKE_LOGIN: 'VALIDATION_REQUIRED' }, 'Verification Required'],
    [{ FAKE_LOGIN: 'onboarding failed' }, "can't use Antigravity"]
  ])('with %j keeps no account', async (env, words) => {
    told = env
    const { one, accounts } = account()
    const signing = one.signIn()
    if (words === 'too long') {
      // No page of anybody else opens, so the person gives up.
      setTimeout(() => one.cancel(), 1_000)
      await expect(signing).rejects.toThrow('cancelled')
      expect(opened).not.toHaveBeenCalled()
    } else {
      await expect(signing).rejects.toThrow(words)
    }
    expect((await accounts.list()).accounts).toEqual([])
  })

  it("reads the limits of the Gemini models and leaves out other makers'", async () => {
    mkdirSync(join(token(), '..'), { recursive: true })
    writeFileSync(token(), 'made up')
    const bucket = (id: string, window: string, remaining_fraction: number) => ({
      id,
      window,
      remaining_fraction,
      reset_time: '2030-01-01T00:00:00Z'
    })
    told = {
      FAKE_USAGE: JSON.stringify({
        status: 'SUCCESS',
        command: {
          name: 'usage',
          data: {
            groups: [
              { name: 'Others', buckets: [bucket('3p-5h', '5h', 0)] },
              {
                name: 'Gemini',
                buckets: [bucket('gemini-5h', '5h', 0.75), bucket('gemini-weekly', 'weekly', 0.4)]
              }
            ]
          }
        }
      })
    }
    const resetsAt = Date.parse('2030-01-01T00:00:00Z')
    expect(await account().accounts.read('')).toMatchObject({
      signedIn: true,
      fiveHours: { usedPercent: 25, resetsAt },
      week: { usedPercent: 60, resetsAt }
    })
    told = { FAKE_USAGE: 'nothing' }
    expect(await account().accounts.read('')).toMatchObject({ signedIn: true, limitsFailed: true })
  })

  it('does not even open the program to read limits while nobody is signed in', async () => {
    expect(await account().accounts.read('')).toMatchObject({ signedIn: false })
    expect(ran).toEqual([])
  })
})
