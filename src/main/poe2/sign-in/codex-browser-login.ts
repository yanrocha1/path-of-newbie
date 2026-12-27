import { CODEX_LOGIN_CANCELLED_MESSAGE } from '../../../shared/agent-accounts/codex/codex-auth-errors'
import { POE2_APP_IDENTITY } from '../../../shared/poe2/app-identity'
import type { SignInInProgress } from './sign-in-in-progress'
import { noteUnfinishedSignIn } from './unfinished-sign-in'
import { talkToSignInProgram, type BrowserLogin, type SignInProgram } from './sign-in-program'

const FAILURES = {
  cancelled: CODEX_LOGIN_CANCELLED_MESSAGE,
  tooLong: 'Codex sign-in took too long to finish. Please try again.',
  failed: 'Codex sign-in failed. Please try again.'
}

type Message = {
  id?: unknown
  method?: unknown
  result?: { authUrl?: unknown; loginId?: unknown }
  error?: unknown
  params?: { success?: unknown; loginId?: unknown }
}

/** Every talk with the program's service starts by saying who is asking. */
export function codexIntroduction(id: number): object {
  return {
    id,
    method: 'initialize',
    params: {
      clientInfo: {
        name: POE2_APP_IDENTITY.slug.replaceAll('-', '_'),
        title: POE2_APP_IDENTITY.displayName,
        version: POE2_APP_IDENTITY.version
      }
    }
  }
}

/** Signs in through the official program's service, which hands over the address and opens nothing. */
export function codexBrowserLogin(signIn: SignInInProgress, program: SignInProgram): BrowserLogin {
  return async (home, setCancel, proxy) => {
    let loginId: unknown = null
    try {
      await talkToSignInProgram({
        home,
        proxy,
        program,
        setCancel,
        failures: FAILURES,
        prepare: () => noteUnfinishedSignIn(home),
        begin: (talk) => talk.send(codexIntroduction(1)),
        onMessage: (raw, talk) => {
          const message = raw as Message
          if (message.id === 1 && message.result) {
            talk.send({ method: 'initialized' })
            talk.send({ id: 2, method: 'account/login/start', params: { type: 'chatgpt' } })
          } else if (message.id === 2 && message.result) {
            loginId = message.result.loginId
            const url = message.result.authUrl
            if (typeof url === 'string' && signIn.show({ url })) {
              talk.waitForPerson()
            } else {
              talk.fail()
            }
          } else if (message.error && (message.id === 1 || message.id === 2)) {
            talk.fail()
          } else if (
            message.method === 'account/login/completed' &&
            (message.params?.loginId ?? loginId) === loginId
          ) {
            if (message.params?.success === true) {
              talk.succeed()
            } else {
              talk.fail()
            }
          }
        }
      })
    } finally {
      signIn.clear()
    }
  }
}
