import type { ChildProcessWithoutNullStreams } from 'node:child_process'
import { createInterface } from 'node:readline'
import type { NetworkProxySettings } from '../../../shared/network/network-proxy'

const LOGIN_TIMEOUT_MS = 600_000
const ANSWER_TIMEOUT_MS = 60_000
const LEAVE_GRACE_MS = 3_000

export type SetCancel = (cancel: (() => boolean) | null) => void

export type BrowserLogin = (
  /** Where the official program keeps this account. */
  home: string,
  setCancel: SetCancel,
  proxy?: NetworkProxySettings
) => Promise<void>

export type SignInProgram = {
  /** Finds the official program and opens it with no window, on that home. */
  start: (
    home: string,
    proxy?: NetworkProxySettings
  ) => ChildProcessWithoutNullStreams | Promise<ChildProcessWithoutNullStreams>
  kill: (child: ChildProcessWithoutNullStreams) => Promise<void>
}

/** Fixed sentences: what the program says holds the sign-in address, so it never goes further. */
export type SignInFailures = { cancelled: string; tooLong: string; failed: string }

export type SignInTalk = {
  send: (message: object) => void
  /** The page opened: from here on it is the person's time that counts. */
  waitForPerson: () => void
  succeed: () => void
  fail: (message?: string) => void
}

/**
 * Runs the official program hidden and talks to it one JSON line at a time until the sign-in
 * ends. It is given time to write the login before being closed.
 */
export async function talkToSignInProgram(options: {
  home: string
  /** How long it may take to say something before it counts as a failure. */
  answerTimeoutMs?: number
  proxy?: NetworkProxySettings
  program: SignInProgram
  setCancel: SetCancel
  failures: SignInFailures
  /** Runs right before the program opens. */
  prepare?: () => void
  begin: (talk: SignInTalk) => void
  onMessage: (message: Record<string, unknown>, talk: SignInTalk) => void
}): Promise<void> {
  const { program, setCancel, failures } = options
  let stop: ((error: Error) => void) | null = null
  let cancelled = false
  let over = false
  setCancel(() => {
    if (cancelled) {
      return false
    }
    cancelled = true
    stop?.(new Error(failures.cancelled))
    return true
  })
  let timer: ReturnType<typeof setTimeout> | undefined
  let succeeded = false
  let child: ChildProcessWithoutNullStreams | null = null
  let left: Promise<true> | null = null
  try {
    options.prepare?.()
    const opening = program.start(options.home, options.proxy)
    const running = opening instanceof Promise ? await opening : opening
    child = running
    left = new Promise((resolve) => running.once('close', () => resolve(true)))
    if (cancelled) {
      // They gave up while the program was being looked for: nothing is said to it.
      running.on('error', () => {})
      throw new Error(failures.cancelled)
    }
    await new Promise<void>((resolve, reject) => {
      stop = reject
      const limit = (ms: number, message: string): void => {
        clearTimeout(timer)
        timer = setTimeout(() => reject(new Error(message)), ms)
      }
      const talk: SignInTalk = {
        send: (message) => void running.stdin.write(`${JSON.stringify(message)}\n`),
        waitForPerson: () => limit(LOGIN_TIMEOUT_MS, failures.tooLong),
        succeed: resolve,
        fail: (message = failures.failed) => reject(new Error(message))
      }
      limit(options.answerTimeoutMs ?? ANSWER_TIMEOUT_MS, failures.failed)
      // A closed pipe is told by the process ending.
      running.stdin.on('error', () => {})
      running.stderr.resume()
      running.once('error', (error: NodeJS.ErrnoException) =>
        talk.fail(error.code === 'ENOENT' ? 'ENOENT' : undefined)
      )
      running.once('close', () => talk.fail())
      createInterface({ input: running.stdout }).on('line', (line) => {
        // The program may still talk while it is being closed; no page opens then.
        if (cancelled || over) {
          return
        }
        let message: unknown = null
        try {
          message = JSON.parse(line)
        } catch {
          return
        }
        if (message && typeof message === 'object') {
          options.onMessage(message as Record<string, unknown>, talk)
        }
      })
      options.begin(talk)
    })
    succeeded = true
  } finally {
    over = true
    clearTimeout(timer)
    setCancel(null)
    if (child && left) {
      child.stdin.end()
      const grace = new Promise<false>((resolve) => {
        setTimeout(() => resolve(false), succeeded ? LEAVE_GRACE_MS : 0)
      })
      if (!(await Promise.race([left, grace]))) {
        await program.kill(child)
      }
    }
  }
}
