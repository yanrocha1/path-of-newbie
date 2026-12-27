import {
  POE2_LIMIT_WINDOWS,
  type Poe2AccountLimits,
  type Poe2LimitName,
  type Poe2LimitWindow
} from '../../../../../shared/poe2/accounts'
import { hourDigits } from '../../i18n/hour-digits'
import type { TextKey } from '../../i18n/use-text'

export const LIMIT_NAMES: Record<Poe2LimitName, TextKey> = {
  fiveHours: 'limitFiveHours',
  week: 'limitWeek',
  other: 'limitOther'
}

/** The windows to show. An account with one of its own, as the free one, has only what it told. */
export function shownLimits(limits: Poe2AccountLimits): Poe2LimitName[] {
  return POE2_LIMIT_WINDOWS.filter((name) => (limits.other ? limits[name] : name !== 'other'))
}

const LOCALES = { pt: 'pt-BR', en: 'en-US' } as const

/** The hour when it is today, else the day too. */
export function returnsAt(
  resetsAt: number,
  language: keyof typeof LOCALES,
  now = Date.now()
): string {
  const date = new Date(resetsAt)
  const today = date.toDateString() === new Date(now).toDateString()
  return date.toLocaleString(LOCALES[language], {
    ...(today ? {} : { weekday: 'short', day: '2-digit', month: '2-digit' }),
    hour: hourDigits(LOCALES[language]),
    minute: '2-digit'
  })
}

/** 0 to 100, or null when the AI did not say: never a zero in its place. The one rounding of every
 *  screen: down, so nothing says the plan is gone while some is left, nor unused once it was. */
export function usedOf(window: Poe2LimitWindow | null): number | null {
  const used = window?.usedPercent
  return typeof used === 'number' && Number.isFinite(used)
    ? used > 0 && used < 1
      ? 1
      : Math.min(100, Math.max(0, Math.floor(used)))
    : null
}

/** The color of a limit, the same here and in the conversation: attention at 75, alert at 90. */
export function limitColor(used: number): string {
  if (used >= 90) {
    return 'var(--poe2-loss)'
  }
  return used >= 75 ? 'var(--poe2-accent)' : 'var(--poe2-gain)'
}
