import { useEffect, useRef, useState } from 'react'
import { POE2_LIMIT_WINDOWS, type Poe2Account } from '../../../../../shared/poe2/accounts'

/** Answers in a row ask once a minute at most. */
const BETWEEN_READINGS_MS = 60_000
/** The AI may take a moment to start the limit over. */
const AFTER_RETURN_MS = 5_000
/** A reading that failed then is tried again, each time after twice as long. */
const FIRST_RETRY_MS = 60_000
const LAST_RETRY_MS = 3_600_000
const LONGEST_TIMER_MS = 2 ** 31 - 1

export function readLimitsOf(id: string): void {
  window.api.poe2Accounts
    .refreshLimits(id)
    .catch((error: unknown) => console.error('[poe2] the limits were not read', error))
}

/** The first return the last reading does not know of yet, or null. */
function nextReturn({ limits }: Poe2Account): number | null {
  const returns = POE2_LIMIT_WINDOWS.flatMap((name) => {
    const resetsAt = limits[name]?.resetsAt
    return resetsAt != null && resetsAt > (limits.readAt ?? 0) ? [resetsAt] : []
  })
  return returns.length > 0 ? Math.min(...returns) : null
}

/** Reads the limits again after an answer, and once the hour a limit starts over has passed. */
export function useFreshLimits(account: Poe2Account | undefined, answering: boolean): void {
  const id = account && !account.needsSignIn ? account.id : null
  const readAt = account?.limits.readAt ?? 0
  // Nothing opens Gemini's program by itself: its limits come after an answer or a click.
  const returnsAt = account && account.ai !== 'gemini' ? nextReturn(account) : null
  const wasAnswering = useRef(answering)
  /** The reading the last answer ended with, until there is another. */
  const [answeredOn, setAnsweredOn] = useState<number | null>(null)
  /** How often the limits were asked for after that return. */
  const [asked, setAsked] = useState({ returnsAt, times: 0 })
  const times = asked.returnsAt === returnsAt ? asked.times : 0

  useEffect(() => {
    if (wasAnswering.current && !answering) {
      setAnsweredOn(readAt)
    }
    wasAnswering.current = answering
  }, [answering, readAt])

  useEffect(() => {
    if (!id || answeredOn === null || readAt !== answeredOn) {
      return undefined
    }
    const timer = setTimeout(
      () => {
        setAnsweredOn(null)
        readLimitsOf(id)
      },
      // A clock set back would make it wait until the hour of the last reading comes again.
      Math.min(BETWEEN_READINGS_MS, Math.max(0, readAt + BETWEEN_READINGS_MS - Date.now()))
    )
    return () => clearTimeout(timer)
  }, [id, answeredOn, readAt])

  useEffect(() => {
    if (!id || returnsAt === null) {
      return undefined
    }
    const wait =
      times === 0
        ? Math.min(Math.max(0, returnsAt + AFTER_RETURN_MS - Date.now()), LONGEST_TIMER_MS)
        : Math.min(FIRST_RETRY_MS * 2 ** (times - 1), LAST_RETRY_MS)
    const timer = setTimeout(() => {
      setAsked({ returnsAt, times: times + 1 })
      readLimitsOf(id)
    }, wait)
    return () => clearTimeout(timer)
  }, [id, returnsAt, times])
}
