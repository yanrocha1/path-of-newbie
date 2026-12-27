import type { NetworkProxySettings } from '../../../shared/network/network-proxy'
import {
  ANTIGRAVITY_ACCOUNT_INELIGIBLE,
  ANTIGRAVITY_SUBSCRIPTION_REQUIRED
} from '../../../shared/agent-accounts/antigravity/antigravity-sign-in-sentences'
import { agyLoginAnswer, agyLoginLink } from '../../antigravity/antigravity-sign-in-url'
import type { SignInInProgress } from '../sign-in/sign-in-in-progress'
import { antigravityHomeArgs, antigravityLoginStamp, prepareAntigravityHome } from './home'
import { assertAntigravityKeepsApart, readAntigravity, type OpenAntigravity } from './program'

const PERSON_HAS_MS = 600_000
const PAGE_WAITS_MS = 60_000

/** Fixed sentences: what the program says may hold the address or the code. */
const CANCELLED = 'Antigravity sign-in was cancelled.'
const TOO_LONG = 'Antigravity sign-in took too long to finish.'
const FAILED = 'Antigravity sign-in failed.'

/** The country or the kind of account comes in the same answer of Google's; it is told as one. */
function whyFailed(said: string, codeSent: boolean): string {
  if (/SUBSCRIPTION_REQUIRED/.test(said)) {
    return ANTIGRAVITY_SUBSCRIPTION_REQUIRED
  }
  if (
    /unsupported[ _-]?(?:location|country|region)|not (?:currently )?available in your/i.test(said)
  ) {
    return 'Antigravity is not available in this country.'
  }
  if (/verification[ _]required|VALIDATION_REQUIRED/i.test(said)) {
    return 'Verification Required'
  }
  if (/onboarding failed|ineligible/i.test(said)) {
    return ANTIGRAVITY_ACCOUNT_INELIGIBLE
  }
  if (/access_denied|denied access/i.test(said)) {
    return CANCELLED
  }
  return codeSent && /invalid_grant|malformed auth code/i.test(said)
    ? 'Antigravity did not accept that code.'
    : FAILED
}

/** Google's sign-in, by the official program: it opens the page, and the app hands it the code. */
export async function signInToAntigravity(input: {
  open: OpenAntigravity
  signIn: SignInInProgress
  cancelled: AbortSignal
  proxy?: NetworkProxySettings
}): Promise<void> {
  const { open, signIn, cancelled, proxy } = input
  const limit = new AbortController()
  const signal = AbortSignal.any([cancelled, limit.signal])
  let timer = setTimeout(() => limit.abort(), PAGE_WAITS_MS)
  let link: string | null = null
  let isOdd = false
  let codeSent = false
  try {
    await assertAntigravityKeepsApart(open, signal)
    await prepareAntigravityHome()
    const before = antigravityLoginStamp()
    signal.throwIfAborted()
    const child = await open(['acp', '--login', ...antigravityHomeArgs()], proxy)
    const ended = await readAntigravity(child, {
      signal,
      onLine: (line) => {
        const found = agyLoginLink(line)
        if (!found || found === link) {
          return
        }
        const shown =
          link === null &&
          signIn.show({
            url: found,
            // On Windows and Mac the program opens the page itself.
            isOpen: process.platform !== 'linux',
            readCode: agyLoginAnswer,
            sendCode: (code) => {
              codeSent = true
              child.stdin.end(`${code}\n`)
            }
          })
        link = found
        if (!shown) {
          isOdd = true
          limit.abort()
          return
        }
        clearTimeout(timer)
        timer = setTimeout(() => limit.abort(), PERSON_HAS_MS)
      }
    })
    signal.throwIfAborted()
    if (ended.code !== 0) {
      throw new Error(whyFailed(ended.all, codeSent))
    }
    const after = antigravityLoginStamp()
    if (typeof after !== 'string' || after === before) {
      throw new Error('Antigravity did not keep the sign-in in the folder of this app.')
    }
  } catch (error) {
    if (cancelled.aborted) {
      throw new Error(CANCELLED, { cause: error })
    }
    if (limit.signal.aborted) {
      throw new Error(isOdd ? FAILED : TOO_LONG, { cause: error })
    }
    throw error
  } finally {
    clearTimeout(timer)
    signIn.clear()
  }
}
