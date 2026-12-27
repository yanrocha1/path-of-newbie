import type { CrashReportRecord } from '../../../shared/crash-reporting/crash-reporting'

export type ReportError = { at: string; text: string }

const NAMES_A_FAILURE = /exception|rejection|error|fail|crash|gone|unresponsive|hang/i

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? { ...value } : {}
}

/** Texts that explain a failure. Others may hold anything, so they stay out. */
const EXPLAINS =
  /^(?:reason|failureReason|processReason|commonReason|error(?:Name|Message|Code)?|systemErrorCode|exceptionCode|exitCode|signalName|processMetricsError|code|kind|type|stage|status|phase)$/

function details(data: Record<string, unknown>): string {
  const stack = data.errorStack
  if (typeof stack === 'string' && stack) {
    return stack
  }
  return Object.entries(data)
    .filter(
      ([key, value]) =>
        typeof value === 'number' ||
        typeof value === 'boolean' ||
        (typeof value === 'string' && value !== '' && EXPLAINS.test(key))
    )
    .map(([key, value]) => `${key}: ${String(value)}`)
    .join(', ')
}

function instant(nanoseconds: unknown): string {
  const milliseconds = Number(nanoseconds) / 1e6
  return milliseconds > 0 && milliseconds < 8.64e15 ? new Date(milliseconds).toISOString() : ''
}

/** The failures in Orca's own local diagnostic text (one JSON per line, newest first). */
export function errorsInDiagnostics(payload: string): ReportError[] {
  return payload.split('\n').flatMap((line): ReportError[] => {
    let entry: Record<string, unknown>
    try {
      entry = record(JSON.parse(line))
    } catch {
      return []
    }
    const attributes = record(entry.attributes)
    const exit = record(entry.exit)
    const crumb = attributes['breadcrumb.name']
    const at = instant(entry.endTimeUnixNano)
    if (typeof crumb === 'string') {
      return NAMES_A_FAILURE.test(crumb)
        ? [{ at, text: `${crumb}: ${details(record(attributes['breadcrumb.data']))}` }]
        : []
    }
    return exit._tag === 'Failure'
      ? [{ at, text: `${String(entry.name)}: ${String(exit.cause ?? '')}` }]
      : []
  })
}

export function errorsInCrashes(crashes: readonly CrashReportRecord[]): ReportError[] {
  return crashes.map((crash) => ({
    at: crash.createdAt,
    text: `${crash.processType} ${crash.reason} (${crash.exitCode ?? '?'}): ${details(crash.details)}`
  }))
}

/** Newest first and each once, however many times it repeated. */
export function latestErrors(errors: readonly ReportError[], limit: number): ReportError[] {
  const seen = new Set<string>()
  return [...errors]
    .sort((a, b) => b.at.localeCompare(a.at))
    .filter(({ text }) => !seen.has(text) && seen.add(text))
    .slice(0, limit)
}
