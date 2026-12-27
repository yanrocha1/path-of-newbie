import { EventEmitter } from 'node:events'
import { PassThrough } from 'node:stream'
import { describe, expect, it, vi } from 'vitest'
import {
  officialSignInUrl,
  signInCode,
  type Poe2SignInProvider
} from '../../../shared/poe2/sign-in'
import { claudeBrowserLogin } from './claude-browser-login'
import { codexBrowserLogin } from './codex-browser-login'
import { planOpening } from './open-for-person'
import { SignInInProgress } from './sign-in-in-progress'
import type { SignInProgram } from './sign-in-program'
import { SignInWaiting } from './sign-in-waiting'

vi.mock('./unfinished-sign-in', () => ({ noteUnfinishedSignIn: vi.fn() }))

const AUTOMATIC =
  'https://claude.com/cai/oauth/authorize?code=true&state=segredo&redirect_uri=http%3A%2F%2Flocalhost%3A5123%2Fcallback'
const PRINTED = 'https://claude.com/cai/oauth/authorize?code=true&state=segredo'
const OPENAI = 'https://auth.openai.com/oauth/authorize?state=segredo'

function screen(provider: Poe2SignInProvider) {
  const outside = { open: vi.fn(), copy: vi.fn(), changed: vi.fn() }
  return { outside, signIn: new SignInInProgress(provider, outside) }
}

describe('the address', () => {
  it('opens only on the company’s own page', () => {
    expect(officialSignInUrl('claude', AUTOMATIC)).toBe(AUTOMATIC)
    expect(officialSignInUrl('codex', OPENAI)).toBe(OPENAI)
    for (const bad of [
      'https://claude.ai.exemplo.com/oauth/authorize',
      'http://claude.ai/oauth/authorize',
      'https://eu@claude.ai/oauth/authorize',
      'https://claude.ai:8443/oauth/authorize',
      'https://claude.ai/outra-pagina',
      'file:///C:/oauth/authorize',
      `${AUTOMATIC}" --outra`,
      OPENAI,
      null
    ]) {
      expect(officialSignInUrl('claude', bad)).toBeNull()
    }
    const { outside, signIn } = screen('codex')
    expect(signIn.show({ url: 'https://exemplo.com/oauth/authorize' })).toBe(false)
    expect(outside.open).not.toHaveBeenCalled()
    expect(signIn.current()).toBeNull()
  })

  it('accepts one line of code letters', () => {
    expect(signInCode('  abc-DEF_123#estado \n')).toBe('abc-DEF_123#estado')
    expect(signInCode('abc123\nrm')).toBeNull()
    expect(signInCode('abc 123')).toBeNull()
    expect(signInCode('')).toBeNull()
  })

  it('opens with the person’s folders from a test copy, and nothing from a hidden run', () => {
    expect(planOpening(OPENAI, { POE2_PERSON_APPDATA: 'C:\\real' }, true)).toEqual({
      kind: 'system'
    })
    expect(planOpening(OPENAI, {}, false)).toEqual({ kind: 'system' })
    expect(planOpening(OPENAI, { ORCA_BACKGROUND_LAUNCH: '1' }, false)).toEqual({ kind: 'nothing' })
    const plan = planOpening(
      OPENAI,
      { APPDATA: 'D:\\casa', HOME: 'D:\\casa', PATH: 'x', POE2_PERSON_APPDATA: 'C:\\real' },
      false
    )
    expect(plan).toMatchObject({
      kind: 'program',
      args: ['url.dll,FileProtocolHandler', OPENAI],
      env: { APPDATA: 'C:\\real', PATH: 'x' }
    })
    expect(plan.kind === 'program' && 'HOME' in plan.env).toBe(false)
  })
})

/** Stands for an official program that talks one JSON line at a time. */
function fakeProgram() {
  const heard: { request_id?: string; request?: unknown; method?: string }[] = []
  const child = Object.assign(new EventEmitter(), {
    stdin: new PassThrough(),
    stdout: new PassThrough(),
    stderr: new PassThrough(),
    pid: 1,
    exitCode: null
  })
  child.stdin.on('data', (chunk) => {
    for (const line of String(chunk).trim().split('\n')) {
      heard.push(JSON.parse(line))
    }
  })
  child.stdin.on('finish', () => child.emit('close', 0))
  const program = {
    start: vi.fn(() => child as unknown as ReturnType<SignInProgram['start']>),
    kill: vi.fn(async () => {})
  }
  return {
    child,
    heard,
    program,
    say: (message: object): void => void child.stdout.write(`${JSON.stringify(message)}\n`)
  }
}

describe.each([
  ['Claude', claudeBrowserLogin, AUTOMATIC],
  ['ChatGPT', codexBrowserLogin, OPENAI]
] as const)('%s', (name, browserLogin, page) => {
  function start() {
    const { outside, signIn } = screen(name === 'Claude' ? 'claude' : 'codex')
    const fake = fakeProgram()
    let cancel: (() => boolean) | null = null
    const login = browserLogin(signIn, fake.program)('C:\\casa', (next) => {
      cancel = next
    })
    login.catch(() => {})
    const claude = name === 'Claude'
    const answer = (id: string, response: object = {}): void =>
      fake.say({
        type: 'control_response',
        response: { subtype: 'success', request_id: id, response }
      })
    return {
      ...fake,
      outside,
      signIn,
      login,
      cancel: () => cancel?.(),
      answer,
      reachPage: async (url: string = page): Promise<void> => {
        if (claude) {
          answer('start')
          await vi.waitFor(() => expect(fake.heard.at(-1)?.request_id).toBe('page'))
          answer('page', { automaticUrl: url, manualUrl: PRINTED })
        } else {
          fake.say({ id: 1, result: {} })
          await vi.waitFor(() => expect(fake.heard.at(-1)?.method).toBe('account/login/start'))
          fake.say({ id: 2, result: { loginId: 'a', authUrl: url } })
        }
      },
      complete: (success: boolean): void => {
        if (!claude) {
          fake.say({ method: 'account/login/completed', params: { loginId: 'a', success } })
        } else if (success) {
          answer('signed-in')
        } else {
          fake.say({
            type: 'control_response',
            response: { subtype: 'error', request_id: 'signed-in', error: `veja ${AUTOMATIC}` }
          })
        }
      }
    }
  }

  it('opens the address the program hands over, and clears it at the end', async () => {
    const it = start()
    await it.reachPage()
    await vi.waitFor(() => expect(it.outside.open).toHaveBeenCalledWith(page))
    expect(it.signIn.current()).toEqual({
      code: name === 'Claude' ? 'offered' : 'automatic'
    })
    it.signIn.copyLink()
    expect(it.outside.copy).toHaveBeenCalledWith(page)
    it.complete(true)
    await it.login
    expect(it.signIn.current()).toBeNull()
    expect(it.program.kill).not.toHaveBeenCalled()
  })

  it('refuses an address that is not the company’s', async () => {
    const it = start()
    await it.reachPage('https://exemplo.com/oauth/authorize')
    await expect(it.login).rejects.toThrow('sign-in failed')
    expect(it.outside.open).not.toHaveBeenCalled()
  })

  it('fails in fixed words, without what the program said', async () => {
    const refused = start()
    await refused.reachPage()
    refused.complete(false)
    await expect(refused.login).rejects.toThrow(/^\w+ sign-in failed\. Please try again\.$/)
    const early = start()
    early.child.emit('close', 1)
    await expect(early.login).rejects.toThrow('sign-in failed')
    const missing = start()
    missing.child.emit('error', Object.assign(new Error('x'), { code: 'ENOENT' }))
    await expect(missing.login).rejects.toThrow('ENOENT')
  })

  it('cancels', async () => {
    const it = start()
    await it.reachPage()
    expect(it.cancel()).toBe(true)
    await expect(it.login).rejects.toThrow('cancelled')
    expect(it.signIn.current()).toBeNull()
  })

  it('says nothing to a program still being looked for when the person gave up', async () => {
    const found = Promise.withResolvers<ReturnType<SignInProgram['start']>>()
    const fake = fakeProgram()
    let cancel: (() => boolean) | null = null
    const { signIn } = screen(name === 'Claude' ? 'claude' : 'codex')
    const program = { ...fake.program, start: () => found.promise } as SignInProgram
    const login = browserLogin(signIn, program)('C:\\casa', (next) => (cancel = next))
    login.catch(() => {})
    expect((cancel as (() => boolean) | null)?.()).toBe(true)
    found.resolve(fake.child as unknown as ReturnType<SignInProgram['start']>)
    await expect(login).rejects.toThrow('cancelled')
    expect(fake.heard).toEqual([])
    expect(fake.child.stdin.writableEnded).toBe(true)
  })

  it('opens nothing for a program that still answers after the person gave up', async () => {
    const it = start()
    expect(it.cancel()).toBe(true)
    if (name === 'Claude') {
      it.answer('page', { automaticUrl: page })
    } else {
      it.say({ id: 2, result: { loginId: 'a', authUrl: page } })
    }
    await expect(it.login).rejects.toThrow('cancelled')
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(it.outside.open).not.toHaveBeenCalled()
  })

  it.runIf(name === 'Claude')('ends when only the code is refused', async () => {
    const it = start()
    await it.reachPage()
    await vi.waitFor(() => expect(it.signIn.current()?.code).toBe('offered'))
    it.signIn.useCode()
    it.signIn.sendCode('codigo#estado')
    it.say({
      type: 'control_response',
      response: { subtype: 'error', request_id: 'code', error: 'x' }
    })
    await expect(it.login).rejects.toThrow('did not accept that code')
    expect(it.signIn.current()).toBeNull()
  })

  it.runIf(name === 'Claude')('hands a pasted code straight to the program', async () => {
    const it = start()
    await it.reachPage()
    await vi.waitFor(() => expect(it.signIn.current()?.code).toBe('offered'))
    expect(it.signIn.sendCode('codigo#estado')).toBe(false)
    it.signIn.useCode()
    expect(it.outside.open).toHaveBeenLastCalledWith(PRINTED)
    expect(it.signIn.sendCode('codigo#estado')).toBe(true)
    await vi.waitFor(() =>
      expect(it.heard.at(-1)?.request).toEqual({
        subtype: 'claude_oauth_callback',
        authorizationCode: 'codigo',
        state: 'estado'
      })
    )
    expect(JSON.stringify(it.outside.changed.mock.calls)).not.toContain('codigo#')
    it.complete(false)
    await expect(it.login).rejects.toThrow('did not accept that code')
  })
})

describe('giving up before the program opens', () => {
  it('stops a sign-in still waiting for its turn', async () => {
    const waiting = new SignInWaiting()
    const turn = Promise.withResolvers<void>()
    const open = vi.fn()
    const login = waiting.run('cancelled', async (begin) => {
      await turn.promise
      begin()
      open()
    })
    expect(waiting.cancel()).toBe(true)
    turn.resolve()
    await expect(login).rejects.toThrow('cancelled')
    expect(open).not.toHaveBeenCalled()
    expect(waiting.cancel()).toBe(false)
  })

  it('leaves the next sign-in alone when an older one ends', async () => {
    const waiting = new SignInWaiting()
    const turn = Promise.withResolvers<void>()
    const older = waiting.run('cancelled', async (begin) => {
      await turn.promise
      begin()
    })
    waiting.cancel()
    const newer = waiting.run('cancelled', async (begin) => {
      await older.catch(() => {})
      begin()
      return 'in'
    })
    turn.resolve()
    await expect(older).rejects.toThrow('cancelled')
    await expect(newer).resolves.toBe('in')
  })
})
