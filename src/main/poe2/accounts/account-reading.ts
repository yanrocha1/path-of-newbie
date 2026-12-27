import type { Poe2LimitWindow } from '../../../shared/poe2/accounts'
import {
  mapCodexRpcRateLimits,
  type RpcRateLimitsResponse
} from '../../rate-limits/providers/codex/codex-rpc-rate-limit-mapper'
import { mapCodexRateLimitWindow } from '../../rate-limits/providers/codex/codex-rate-limit-window-mapper'
import { codexIntroduction } from '../sign-in/codex-browser-login'
import {
  CODEX_MONTHLY_WINDOW_MINUTES,
  CODEX_SESSION_WINDOW_MINUTES,
  CODEX_WEEKLY_WINDOW_MINUTES
} from '../../rate-limits/providers/codex/codex-rate-limit-window-classification'
import { talkToSignInProgram, type SignInProgram } from '../sign-in/sign-in-program'
import { readClaudeAuthStatus } from './claude-auth-status'

/** What an official program said about the account it is signed in to. Null is "it did not say". */
export type AccountReading = {
  signedIn: boolean
  email: string | null
  plan: string | null
  /** ChatGPT only: the company or school place, and which account the limits are of. */
  workspace?: string | null
  accountId?: string | null
  fiveHours: Poe2LimitWindow | null
  week: Poe2LimitWindow | null
  other?: Poe2LimitWindow | null
  /** It told whose the account is and then failed to read the limits, which is not "no limits". */
  limitsFailed?: true
}

export type ReadAccount = (home: string) => Promise<AccountReading>

const FAILURES = {
  cancelled: 'The account reading was cancelled.',
  tooLong: 'The account reading took too long.',
  failed: 'The official program did not answer about the account.'
}
const ANSWER_TIMEOUT_MS = 30_000
const SIGNED_OUT: AccountReading = {
  signedIn: false,
  email: null,
  plan: null,
  fiveHours: null,
  week: null
}

type Told = Record<string, unknown>

function told(value: unknown): Told {
  return value && typeof value === 'object' ? (value as Told) : {}
}

function words(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null
}

function percent(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(100, Math.max(0, value))
    : null
}

function claudeWindow(value: unknown): Poe2LimitWindow | null {
  const { utilization, resets_at: resetsAt } = told(value)
  const at = typeof resetsAt === 'string' ? Date.parse(resetsAt) : Number.NaN
  const window = {
    usedPercent: percent(utilization),
    resetsAt: Number.isNaN(at) ? null : at
  }
  return window.usedPercent === null && window.resetsAt === null ? null : window
}

const LACKS_REQUEST =
  /(?:unknown|unsupported|unrecognized).*(?:request|method|subtype|variant)|method not found/i

/** A program that does not have the request at all: what it cannot tell is unknown, not a failure. */
function lacksRequest(error: unknown): boolean {
  const { code, message } = told(error)
  const said = typeof error === 'string' ? error : message
  return code === -32_601 || (typeof said === 'string' && LACKS_REQUEST.test(said))
}

/** Claude's `/usage` numbers. Its maker calls this request experimental: without it, nothing is known. */
export function claudeAccountReader(
  program: SignInProgram,
  statusProgram: SignInProgram
): ReadAccount {
  return async (home) => {
    let reading = SIGNED_OUT
    const ask = (id: string, request: object): object => ({
      type: 'control_request',
      request_id: id,
      request
    })
    await talkToSignInProgram({
      home,
      program,
      setCancel: () => {},
      failures: FAILURES,
      answerTimeoutMs: ANSWER_TIMEOUT_MS,
      begin: (talk) => talk.send(ask('start', { subtype: 'initialize' })),
      onMessage: (message, talk) => {
        const answer = message.type === 'control_response' ? told(message.response) : {}
        const body = told(answer.response)
        if (answer.request_id === 'start') {
          const account = told(body.account)
          const email = words(account.email)
          const plan = words(account.subscriptionType)
          if (answer.subtype !== 'success') {
            talk.fail()
          } else if (!email && !plan) {
            talk.succeed()
          } else {
            reading = { ...SIGNED_OUT, signedIn: true, email, plan }
            talk.send(ask('usage', { subtype: 'get_usage', skip_behaviors: true }))
          }
        } else if (answer.request_id === 'usage') {
          if (answer.subtype === 'success') {
            const limits = told(body.rate_limits)
            reading = {
              ...reading,
              plan: words(body.subscription_type) ?? reading.plan,
              fiveHours: claudeWindow(limits.five_hour),
              week: claudeWindow(limits.seven_day)
            }
          } else if (!lacksRequest(answer.error)) {
            reading = { ...reading, limitsFailed: true }
          }
          talk.succeed()
        }
      }
    })
    // Its service refused the login: the program forgets it, and only then says so.
    if (reading.signedIn && !reading.fiveHours && !reading.week) {
      const status = await readClaudeAuthStatus(statusProgram, home)
      return status.loggedIn ? reading : SIGNED_OUT
    }
    return reading
  }
}

/** The program's own words when OpenAI no longer takes the login. No internet is not that. */
function refusedLogin(error: unknown): boolean {
  const { message } = told(error)
  return (
    typeof message === 'string' && /sign in again|\b401\b|token_(?:revoked|expired)/i.test(message)
  )
}

const USUAL_MINUTES = [CODEX_SESSION_WINDOW_MINUTES, CODEX_WEEKLY_WINDOW_MINUTES]

/** Sets apart a window that is neither of 5 hours nor weekly: Orca's reading would call it one of them. */
function apartFromUsual(result: Told): { usual: RpcRateLimitsResponse; other: Told | null } {
  const limits = told(result.rateLimits)
  const monthly = limits.planType === 'free' || limits.planType === 'go'
  const isOther = (name: 'primary' | 'secondary'): boolean => {
    const minutes =
      told(limits[name]).windowDurationMins ??
      (monthly && name === 'primary' ? CODEX_MONTHLY_WINDOW_MINUTES : null)
    return (
      typeof minutes === 'number' && USUAL_MINUTES.every((usual) => Math.abs(minutes - usual) > 1)
    )
  }
  const others = (['primary', 'secondary'] as const).filter((name) => limits[name] && isOther(name))
  const kept = { ...limits, ...Object.fromEntries(others.map((name) => [name, null])) }
  return {
    usual: { ...result, rateLimits: kept },
    other: others[0] ? told(limits[others[0]]) : null
  }
}

/** The ChatGPT account and its limits, from the service of OpenAI's own program. */
export function codexAccountReader(program: SignInProgram): ReadAccount {
  return async (home) => {
    let reading = SIGNED_OUT
    await talkToSignInProgram({
      home,
      program,
      setCancel: () => {},
      failures: FAILURES,
      answerTimeoutMs: ANSWER_TIMEOUT_MS,
      begin: (talk) => talk.send(codexIntroduction(1)),
      onMessage: (message, talk) => {
        // The program also asks and tells things of its own; only the answers matter here.
        if (message.method !== undefined) {
          return
        }
        if (message.error && message.id === 2 && refusedLogin(message.error)) {
          talk.succeed()
        } else if (message.error && message.id === 3) {
          // Whose it is was told; how much is left was not.
          if (refusedLogin(message.error)) {
            reading = SIGNED_OUT
          } else if (!lacksRequest(message.error)) {
            reading = { ...reading, limitsFailed: true }
          }
          talk.succeed()
        } else if (message.error) {
          talk.fail()
        } else if (message.id === 1) {
          talk.send({ method: 'initialized' })
          talk.send({ id: 2, method: 'account/read', params: {} })
        } else if (message.id === 2) {
          const account = told(told(message.result).account)
          // An API key is paid by use: it has no plan and no such limits.
          if (account.type !== 'chatgpt') {
            talk.succeed()
            return
          }
          reading = {
            ...SIGNED_OUT,
            signedIn: true,
            email: words(account.email),
            plan: words(account.planType),
            workspace: words(account.workspaceName)
          }
          talk.send({ id: 3, method: 'account/rateLimits/read', params: {} })
        } else if (message.id === 3) {
          const { usual, other } = apartFromUsual(told(message.result))
          const limits = mapCodexRpcRateLimits(usual)
          const window = (from: typeof limits.session): Poe2LimitWindow | null =>
            from ? { usedPercent: percent(from.usedPercent), resetsAt: from.resetsAt } : null
          reading = {
            ...reading,
            plan: words(limits.planType) ?? reading.plan,
            accountId: words(told(message.result).accountId),
            fiveHours: window(limits.session),
            week: window(limits.weekly),
            ...(other && {
              other: window(mapCodexRateLimitWindow(other, CODEX_MONTHLY_WINDOW_MINUTES))
            })
          }
          talk.succeed()
        }
      }
    })
    return reading
  }
}
