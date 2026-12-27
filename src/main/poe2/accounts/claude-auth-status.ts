import type { SignInProgram } from '../sign-in/sign-in-program'

/** What `claude auth status` tells. It answers from what it keeps, without asking its service. */
export type ClaudeAuthStatus = {
  loggedIn: boolean
  email: string | null
  organizationUuid: string | null
  organizationName: string | null
  plan: string | null
}

const ANSWER_TIMEOUT_MS = 30_000
const MAX_ANSWER_LENGTH = 64 * 1024

function words(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null
}

/** Null when the answer is not one: an unreadable answer is not "signed out". */
export function parseClaudeAuthStatus(answer: string): ClaudeAuthStatus | null {
  let told: unknown
  try {
    told = JSON.parse(answer)
  } catch {
    return null
  }
  if (!told || typeof told !== 'object' || !('loggedIn' in told)) {
    return null
  }
  const status = told as Record<string, unknown>
  return typeof status.loggedIn === 'boolean'
    ? {
        loggedIn: status.loggedIn,
        email: words(status.email),
        organizationUuid: words(status.orgId),
        organizationName: words(status.orgName),
        plan: words(status.subscriptionType)
      }
    : null
}

/** The answer itself never goes to an error or to the log. */
export async function readClaudeAuthStatus(
  program: SignInProgram,
  home: string
): Promise<ClaudeAuthStatus> {
  const child = await program.start(home)
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    const answer = await new Promise<string>((resolve, reject) => {
      let text = ''
      const failed = (): void => reject(new Error('Claude did not say whose the account is.'))
      timer = setTimeout(failed, ANSWER_TIMEOUT_MS)
      child.stdout.setEncoding('utf8')
      child.stdout.on('data', (part: string) => {
        text += part
        if (text.length > MAX_ANSWER_LENGTH) {
          failed()
        }
      })
      child.stderr.resume()
      child.stdin.on('error', () => {})
      child.once('error', failed)
      // Signed out ends with an error code and still answers.
      child.once('close', () => resolve(text))
      child.stdin.end()
    })
    const status = parseClaudeAuthStatus(answer)
    if (!status) {
      throw new Error('Claude did not say whose the account is.')
    }
    return status
  } finally {
    clearTimeout(timer)
    if (child.exitCode === null) {
      await program.kill(child)
    }
  }
}
