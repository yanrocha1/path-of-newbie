import { CLAUDE_PASTED_CODE_REJECTED_MESSAGE } from '../../claude-accounts/sign-in/claude-pasted-code-login'
import { CLAUDE_SIGN_IN_FAILED_MESSAGE } from '../../../shared/agent-accounts/claude/claude-sign-in-link'
import type { SignInInProgress } from './sign-in-in-progress'
import { noteUnfinishedSignIn } from './unfinished-sign-in'
import { talkToSignInProgram, type BrowserLogin, type SignInProgram } from './sign-in-program'

/** Claude's own service for apps that show the sign-in themselves. It says no more than that. */
export const CLAUDE_SIGN_IN_ARGS = [
  '-p',
  '--input-format',
  'stream-json',
  '--output-format',
  'stream-json',
  '--verbose',
  '--strict-mcp-config',
  '--setting-sources',
  '',
  '--no-session-persistence'
] as const

const FAILURES = {
  cancelled: 'Claude sign-in was cancelled.',
  tooLong: 'Claude sign-in took too long to finish.',
  failed: CLAUDE_SIGN_IN_FAILED_MESSAGE
}

const ASKED: ReadonlySet<string> = new Set(['start', 'page', 'code', 'signed-in'])

type Answer = {
  subtype?: unknown
  request_id?: unknown
  response?: { automaticUrl?: unknown; manualUrl?: unknown }
}

/** Signs in through the official program, which hands over its two addresses and opens nothing. */
export function claudeBrowserLogin(signIn: SignInInProgress, program: SignInProgram): BrowserLogin {
  return async (home, setCancel, proxy) => {
    let codeSent = false
    const ask = (id: string, request: object): object => ({
      type: 'control_request',
      request_id: id,
      request
    })
    try {
      await talkToSignInProgram({
        home,
        proxy,
        program,
        setCancel,
        failures: FAILURES,
        prepare: () => noteUnfinishedSignIn(home),
        begin: (talk) => talk.send(ask('start', { subtype: 'initialize' })),
        onMessage: (message, talk) => {
          const answer = message.type === 'control_response' ? (message.response as Answer) : null
          const id = answer?.request_id
          if (!answer || typeof id !== 'string' || !ASKED.has(id)) {
            return
          }
          if (answer.subtype !== 'success') {
            talk.fail(codeSent ? CLAUDE_PASTED_CODE_REJECTED_MESSAGE : undefined)
          } else if (id === 'start') {
            talk.send(ask('page', { subtype: 'claude_authenticate', loginWithClaudeAi: true }))
          } else if (id === 'signed-in') {
            talk.succeed()
          } else if (id === 'page') {
            const url = answer.response?.automaticUrl
            const codeUrl = answer.response?.manualUrl
            const opened =
              typeof url === 'string' &&
              signIn.show({
                url,
                codeUrl: typeof codeUrl === 'string' ? codeUrl : null,
                sendCode: (code) => {
                  codeSent = true
                  // The site joins the code and the sign-in it belongs to with a #.
                  const [authorizationCode, state = ''] = code.split('#')
                  talk.send(
                    ask('code', { subtype: 'claude_oauth_callback', authorizationCode, state })
                  )
                }
              })
            if (!opened) {
              talk.fail()
              return
            }
            talk.waitForPerson()
            talk.send(ask('signed-in', { subtype: 'claude_oauth_wait_for_completion' }))
          }
        }
      })
    } finally {
      signIn.clear()
    }
  }
}
