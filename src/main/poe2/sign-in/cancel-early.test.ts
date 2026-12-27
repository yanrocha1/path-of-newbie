import { expect, it, vi } from 'vitest'
import { ClaudeAccountService } from '../../claude-accounts/service'
import { CodexAccountService } from '../../codex-accounts/service'
import { SignInWaiting } from './sign-in-waiting'

/** The real service with its queue and folders replaced: the program only opens once `ready` resolves. */
function waitingService(service: object, ready: Promise<void>) {
  const browserLogin = vi.fn(async () => {})
  const fake = Object.assign(Object.create(service), {
    browserLogin,
    signInWaiting: new SignInWaiting(),
    mutations: { person: (operation: () => Promise<unknown>) => operation() },
    store: { getSettings: () => ({}) },
    registration: {
      add: async (_target: unknown, login: (home: string) => Promise<void>) => {
        await ready
        await login('C:\\casa')
      },
      signIn: async (_request: unknown, login: (folder: object) => Promise<void>) => {
        await ready
        await login({ windowsPath: 'C:\\casa', wslDistro: null })
      }
    }
  }) as { addAccount: () => Promise<unknown>; cancelPendingLogin: () => boolean }
  return { fake, browserLogin }
}

it.each([
  ['Claude', ClaudeAccountService.prototype],
  ['ChatGPT', CodexAccountService.prototype]
])('%s: cancelling while the folder is prepared opens nothing', async (_name, service) => {
  const ready = Promise.withResolvers<void>()
  const { fake, browserLogin } = waitingService(service, ready.promise)
  const login = fake.addAccount()
  login.catch(() => {})
  expect(fake.cancelPendingLogin()).toBe(true)
  ready.resolve()
  await expect(login).rejects.toThrow('cancelled')
  expect(browserLogin).not.toHaveBeenCalled()
  await fake.addAccount()
  expect(browserLogin).toHaveBeenCalledOnce()
})
