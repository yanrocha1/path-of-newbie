import { readFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import type { NetworkProxySettings } from '../../../shared/network/network-proxy'
import type { Poe2LimitWindow } from '../../../shared/poe2/accounts'
import type { RateLimitWindow } from '../../../shared/agent-usage/rate-limits/rate-limit-types'
import { writeFileAtomically } from '../../filesystem/atomic-file-publication'
import { getProfileUserDataPath } from '../../orca-profiles/profile-storage-paths'
import {
  ANTIGRAVITY_USAGE_SUBCOMMAND_ARGS,
  ANTIGRAVITY_USAGE_TIMEOUT_MS
} from '../../rate-limits/providers/antigravity/antigravity-usage-command'
import {
  parseAntigravityUsageStdout,
  readAntigravityErrorEnvelope
} from '../../rate-limits/providers/antigravity/antigravity-usage-response'
import type { AccountReading } from '../accounts/account-reading'
import type { AccountsOfAi } from '../accounts/poe2-accounts'
import type { SignInInProgress } from '../sign-in/sign-in-in-progress'
import { antigravityHome, isAntigravitySignedIn, removeAntigravityHome } from './home'
import { signInToAntigravity } from './login'
import { readAntigravity, type OpenAntigravity } from './program'

/** What the app keeps of the account: never the login, nor whose it is, which the program does not say. */
type Kept = { signedInAt: number; nickname: string | null }

const keptFile = (): string => join(getProfileUserDataPath(), 'poe2-antigravity-account.json')

async function readKept(): Promise<Kept | null> {
  try {
    const { signedInAt, nickname }: Partial<Kept> = JSON.parse(await readFile(keptFile(), 'utf8'))
    return typeof signedInAt === 'number'
      ? { signedInAt, nickname: typeof nickname === 'string' && nickname ? nickname : null }
      : null
  } catch {
    return null
  }
}

const SIGNED_OUT =
  /not (?:logged|signed) in|log ?in required|sign ?in required|unauthenticated|invalid_grant/i

const windowOf = (window: RateLimitWindow | null | undefined): Poe2LimitWindow | null =>
  window ? { usedPercent: window.usedPercent, resetsAt: window.resetsAt } : null

/** How much is left for the Gemini models, as the program tells it. It spends nothing of it. */
export async function readAntigravityLimits(open: OpenAntigravity): Promise<AccountReading> {
  const reading: AccountReading = {
    signedIn: isAntigravitySignedIn(),
    email: null,
    plan: null,
    fiveHours: null,
    week: null
  }
  if (!reading.signedIn) {
    return reading
  }
  const { out, all } = await readAntigravity(await open(ANTIGRAVITY_USAGE_SUBCOMMAND_ARGS), {
    signal: AbortSignal.timeout(ANTIGRAVITY_USAGE_TIMEOUT_MS)
  })
  const told = parseAntigravityUsageStdout(out)
  if (!told) {
    return SIGNED_OUT.test(readAntigravityErrorEnvelope(out) ?? all)
      ? { ...reading, signedIn: false }
      : { ...reading, limitsFailed: true }
  }
  // Those of other makers' models, which this app does not use, come beside them.
  const gemini = told.buckets.filter(({ id }) => id.startsWith('gemini-'))
  return {
    ...reading,
    fiveHours: windowOf(gemini.find(({ windowMinutes }) => windowMinutes === 300)),
    week: windowOf(gemini.find(({ windowMinutes }) => windowMinutes === 10_080))
  }
}

/** The one Google account of Antigravity in this app. The program keeps one, so there is no list. */
export class AntigravityAccount {
  private cancelling: AbortController | null = null

  constructor(
    private readonly outside: {
      open: OpenAntigravity
      signIn: SignInInProgress
      proxy: () => NetworkProxySettings | undefined
      /** Whatever runs on the login that is about to change. */
      stopChats: () => Promise<void>
    },
    private readonly now: () => number = Date.now
  ) {}

  async signIn(): Promise<void> {
    if (this.cancelling) {
      throw new Error('An Antigravity sign-in is already under way.')
    }
    const cancelling = new AbortController()
    this.cancelling = cancelling
    const { open, signIn, proxy, stopChats } = this.outside
    try {
      await stopChats()
      await signInToAntigravity({ open, signIn, cancelled: cancelling.signal, proxy: proxy() })
      const before = await readKept()
      this.keep({ signedInAt: this.now(), nickname: before?.nickname ?? null })
    } finally {
      this.cancelling = null
    }
  }

  cancel(): void {
    this.cancelling?.abort()
  }

  asAccounts(): AccountsOfAi {
    return {
      list: async () => {
        const kept = await readKept()
        if (!kept) {
          return { accounts: [], activeId: null }
        }
        const id = `gemini-${kept.signedInAt}`
        return {
          activeId: id,
          accounts: [
            {
              id,
              // Another Google account may come in each time, and the program does not say which.
              person: id,
              home: antigravityHome(),
              email: null,
              nickname: kept.nickname,
              needsSignIn: !isAntigravitySignedIn(),
              signedInAt: kept.signedInAt
            }
          ]
        }
      },
      select: async () => {},
      rename: async (_id, name) => {
        const kept = await readKept()
        if (kept) {
          this.keep({ ...kept, nickname: name?.trim().slice(0, 80) || null })
        }
      },
      remove: async () => {
        this.cancel()
        await this.outside.stopChats()
        await removeAntigravityHome()
        await rm(keptFile(), { force: true })
      },
      read: () => readAntigravityLimits(this.outside.open),
      onlyWhenAsked: true
    }
  }

  private keep(kept: Kept): void {
    writeFileAtomically(keptFile(), JSON.stringify(kept), { mode: 0o600 })
  }
}
