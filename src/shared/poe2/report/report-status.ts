/** How a report's sender asks what became of it. The app, the service (`relatos/`) and the reader's
 *  script share this file, so it depends on nothing but its neighbour. */
import { isReportNumber } from './sent-report.ts'

export const STATUS_TYPE = 'application/x-path-of-newbie-status'
export const STATUS_LIMITS = { asks: 30, bytes: 8 * 1024, answer: 600, version: 40 } as const

export type ReportClaim = { id: string; secret: string }
/** What the owner wrote about one report. */
export type ReportState = { seen: boolean; fixed: string | null; answer: string | null }

const SECRET = /^[0-9a-f]{64}$/
export const FIXED_VERSION = /^\d{1,4}(?:\.\d{1,4}){1,3}(?:-[\w.]{1,20})?$/

const hex = (bytes: Uint8Array): string =>
  Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')

export const newReportSecret = (): string => hex(crypto.getRandomValues(new Uint8Array(32)))

export const isReportSecret = (value: unknown): value is string =>
  typeof value === 'string' && SECRET.test(value)

/** What the service keeps in the secret's place: it opens nothing for whoever reads it. */
export async function lockOf(secret: string): Promise<string> {
  const print = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret))
  return hex(new Uint8Array(print))
}

function parsed(text: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(text)
    return typeof value === 'object' && value !== null && !Array.isArray(value)
      ? { ...value }
      : null
  } catch {
    return null
  }
}

const isClaim = (value: unknown): value is ReportClaim => {
  const { id, secret, ...others } = Object(value)
  return isReportNumber(id) && isReportSecret(secret) && Object.keys(others).length === 0
}

export function readClaims(text: string): ReportClaim[] | null {
  const { v, asks, ...others } = parsed(text) ?? {}
  return v === 1 &&
    Object.keys(others).length === 0 &&
    Array.isArray(asks) &&
    asks.length > 0 &&
    asks.length <= STATUS_LIMITS.asks &&
    asks.every(isClaim)
    ? asks.map(({ id, secret }) => ({ id, secret }))
    : null
}

/** Null for anything that is not a state: the app shows only what this lets through. */
export function asState(value: unknown): ReportState | null {
  const { seen, fixed, answer } = Object(value)
  return typeof seen === 'boolean' &&
    (fixed === null || (typeof fixed === 'string' && FIXED_VERSION.test(fixed))) &&
    (answer === null || (typeof answer === 'string' && answer.length <= STATUS_LIMITS.answer))
    ? { seen, fixed, answer }
    : null
}

export const readState = (text: string): ReportState | null => asState(parsed(text))
