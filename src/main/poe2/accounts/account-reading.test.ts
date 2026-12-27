import { EventEmitter } from 'node:events'
import { PassThrough } from 'node:stream'
import { describe, expect, it, vi } from 'vitest'
import type { SignInProgram } from '../sign-in/sign-in-program'
import { claudeAccountReader, codexAccountReader } from './account-reading'

const HOME = 'D:\\account\\home'

type Heard = { id?: number; method?: string; request_id?: string; request?: { subtype: string } }

/** An official program that answers each line with what `reply` gives for it. */
function program(reply: (heard: Heard) => object | null) {
  const child = Object.assign(new EventEmitter(), {
    stdin: new PassThrough(),
    stdout: new PassThrough(),
    stderr: new PassThrough(),
    pid: 1,
    exitCode: null
  })
  child.stdin.on('data', (chunk) => {
    for (const line of String(chunk).trim().split('\n')) {
      const answer = reply(JSON.parse(line))
      if (answer) {
        child.stdout.write(`${JSON.stringify(answer)}\n`)
      }
    }
  })
  child.stdin.on('finish', () => child.emit('close', 0))
  return {
    start: vi.fn(() => child as unknown as ReturnType<SignInProgram['start']>),
    kill: vi.fn(async () => {})
  }
}

function claude(account: object, usage: object | null) {
  return program(({ request_id, request }) => ({
    type: 'control_response',
    response: {
      request_id,
      ...(request?.subtype === 'initialize'
        ? { subtype: 'success', response: { account } }
        : usage
          ? { subtype: 'success', response: usage }
          : { subtype: 'error', error: 'unknown request' })
    }
  }))
}

function codex(account: object | null, rateLimits: object) {
  return program(({ id, method }) => {
    const result = {
      initialize: {},
      'account/read': { account },
      'account/rateLimits/read': { rateLimits }
    }
    return id === undefined ? null : { id, result: result[method as keyof typeof result] }
  })
}

/** `claude auth status`: one answer, and it ends. */
function status(loggedIn: boolean) {
  const child = Object.assign(new EventEmitter(), {
    stdin: new PassThrough(),
    stdout: new PassThrough(),
    stderr: new PassThrough(),
    exitCode: 0
  })
  child.stdin.on('finish', () => {
    child.stdout.on('end', () => child.emit('close', loggedIn ? 0 : 1))
    child.stdout.end(JSON.stringify({ loggedIn, email: loggedIn ? 'one@example.com' : null }))
  })
  return {
    start: vi.fn(() => child as unknown as ReturnType<SignInProgram['start']>),
    kill: vi.fn(async () => {})
  }
}

const PERSON = { email: 'one@example.com', subscriptionType: 'pro' }

describe('claudeAccountReader', () => {
  it('reads both windows, and leaves what was not told as unknown', async () => {
    const official = claude(PERSON, {
      subscription_type: 'max',
      rate_limits: {
        five_hour: { utilization: 37.5, resets_at: '2026-12-23T20:00:00Z' },
        seven_day: { utilization: null, resets_at: '2026-12-30T20:00:00Z' }
      }
    })
    await expect(claudeAccountReader(official, status(true))('C:\\casa')).resolves.toEqual({
      signedIn: true,
      email: 'one@example.com',
      plan: 'max',
      fiveHours: { usedPercent: 37.5, resetsAt: Date.UTC(2026, 11, 23, 20) },
      week: { usedPercent: null, resetsAt: Date.UTC(2026, 11, 30, 20) }
    })
    expect(official.start).toHaveBeenCalledWith('C:\\casa', undefined)
  })

  it('still knows the account when the experimental request is gone', async () => {
    await expect(claudeAccountReader(claude(PERSON, null), status(true))(HOME)).resolves.toEqual({
      signedIn: true,
      email: 'one@example.com',
      plan: 'pro',
      fiveHours: null,
      week: null
    })
  })

  it('asks to sign in again once Claude itself gave the login up', async () => {
    const reading = claudeAccountReader(claude(PERSON, { rate_limits: null }), status(false))(HOME)
    await expect(reading).resolves.toMatchObject({ signedIn: false, email: null })
  })

  it('tells that nobody is signed in', async () => {
    const official = claude({ tokenSource: 'none' }, {})
    await expect(claudeAccountReader(official, status(true))(HOME)).resolves.toMatchObject({
      signedIn: false
    })
  })
})

describe('codexAccountReader', () => {
  const LIMITS = {
    primary: { usedPercent: 12, windowDurationMins: 300, resetsAt: 1_800_000_000 },
    secondary: { usedPercent: 80, windowDurationMins: 10_080, resetsAt: null }
  }

  it('reads the account, the plan and both windows', async () => {
    const official = codex({ type: 'chatgpt', email: 'one@example.com', planType: 'plus' }, LIMITS)
    await expect(codexAccountReader(official)('C:\\casa')).resolves.toEqual({
      signedIn: true,
      email: 'one@example.com',
      plan: 'plus',
      workspace: null,
      accountId: null,
      fiveHours: { usedPercent: 12, resetsAt: 1_800_000_000_000 },
      week: { usedPercent: 80, resetsAt: null }
    })
  })

  it.each([{ windowDurationMins: 43_200 }, {}])(
    "never calls the free account's monthly limit a 5-hour one: %j",
    async (length) => {
      const official = codex(
        { type: 'chatgpt', email: 'one@example.com', planType: 'free' },
        { planType: 'free', primary: { usedPercent: 40, resetsAt: 1_800_000_000, ...length } }
      )
      await expect(codexAccountReader(official)(HOME)).resolves.toMatchObject({
        plan: 'free',
        fiveHours: null,
        week: null,
        other: { usedPercent: 40, resetsAt: 1_800_000_000_000 }
      })
    }
  )

  it.each([null, { type: 'apiKey' }])('takes %j for no account', async (account) => {
    await expect(codexAccountReader(codex(account, LIMITS))(HOME)).resolves.toMatchObject({
      signedIn: false,
      fiveHours: null
    })
  })

  const REFUSED = 'Your access token could not be refreshed. Please log out and sign in again.'
  const refusing = (method: string, message: string) =>
    program((heard) => {
      if (heard.id === undefined) {
        return null
      }
      const account = { type: 'chatgpt', email: 'one@example.com', planType: 'plus' }
      return heard.method === method
        ? { id: heard.id, error: { code: -32603, message } }
        : { id: heard.id, result: { account } }
    })

  it.each(['account/read', 'account/rateLimits/read'])(
    'asks to sign in again when %s is refused',
    async (method) => {
      const reading = codexAccountReader(refusing(method, REFUSED))(HOME)
      await expect(reading).resolves.toMatchObject({ signedIn: false })
    }
  )

  it('does not take a missing connection for a refused login', async () => {
    const offline = 'workspace routing discovery failed'
    await expect(codexAccountReader(refusing('account/read', offline))(HOME)).rejects.toThrow()
    await expect(
      codexAccountReader(refusing('account/rateLimits/read', offline))(HOME)
    ).resolves.toMatchObject({
      signedIn: true,
      email: 'one@example.com',
      week: null,
      // Not the same as an AI that has no limits to tell.
      limitsFailed: true
    })
    const gone = await codexAccountReader(refusing('account/rateLimits/read', 'Method not found'))(
      HOME
    )
    expect(gone.limitsFailed).toBeUndefined()
  })

  it('fails instead of inventing when the program ends without an answer', async () => {
    const official = program(() => null)
    const reading = codexAccountReader(official)(HOME)
    official.start.mock.results[0]?.value.emit('close', 1)
    await expect(reading).rejects.toThrow('did not answer')
  })
})
