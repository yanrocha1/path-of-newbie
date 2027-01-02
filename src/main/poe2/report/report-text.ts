import { setImmediate as nextTurn } from 'node:timers/promises'
import {
  REPORT_AIS,
  REPORT_LIMITS,
  shortenedForReport,
  type Poe2ReportRequest
} from '../../../shared/poe2/report'
import { LONGEST_ERROR } from '../../../shared/poe2/report/sent-report'
import { latestErrors, type ReportError } from './report-errors'
import { minimalError, withoutCutEnds } from './report-minimal-error'
import { itemForReport } from './report-item'
import { createReportRedactor, CUT, type ReportIdentity } from './report-redaction'
import { REPORT_WORDS } from './report-words'

/** Before anything is searched in it, so a huge one costs no more than a long one. */
const MAX_ERROR_LENGTH = 1_500
const MAX_PROGRAM_ERRORS = 10

export type ReportFacts = {
  now: Date
  version: string
  system: string
  memoryBytes: { total: number; free: number; app: number }
  /** What the program itself saw fail. */
  errors: readonly ReportError[]
  /** The build's summary, already without what its author wrote; null when there is none. */
  build: string | null
}

/** `2026-12-23 14:30`, on the person's clock: it is the one they will mention. */
export function localMinute(date: Date): string {
  return Number.isNaN(date.getTime()) ? '?' : date.toLocaleString('sv-SE').slice(0, 16)
}

function gigabytes(bytes: number): string {
  return (bytes / 1024 ** 3).toFixed(1)
}

/** `{"class":"Witch"}` as `class: Witch`, one per line. */
function readable(value: unknown, indent = ''): string[] {
  if (Array.isArray(value)) {
    return value.every((entry) => typeof entry !== 'object' || entry === null)
      ? value.map((entry) => `${indent}- ${String(entry)}`)
      : value.flatMap((entry) => [`${indent}-`, ...readable(entry, `${indent}  `)])
  }
  if (typeof value !== 'object' || value === null) {
    return [`${indent}${String(value)}`]
  }
  return Object.entries(value).flatMap(([key, entry]) =>
    typeof entry === 'object' && entry !== null
      ? [`${indent}${key}:`, ...readable(entry, `${indent}  `)]
      : [`${indent}${key}: ${String(entry)}`]
  )
}

function readableBuild(summary: string): string {
  try {
    return readable(JSON.parse(summary)).join('\n')
  } catch {
    return summary
  }
}

function section(title: string, body: string): string {
  return `${title.toUpperCase()}\n${body}`
}

/** A message we shortened may end inside something that no longer looks like what it was. */
function wholeMessage(text: string): string {
  return text.length >= REPORT_LIMITS.text - 200 && text.endsWith('…') ? withoutCutEnds(text) : text
}

/** What tells one failure from another: the first line of the latest one, as it is in the text. */
function errorIn(text: string | undefined): string | null {
  const line = text?.split(/\p{C}/u)[0] ?? ''
  return (
    Array.from(line)
      .slice(0, LONGEST_ERROR / 2)
      .join('')
      .trim() || null
  )
}

export type WrittenReport = {
  summary: string
  extras: string | null
  /** What of it also goes apart, to put the same reports together: only words that are in the text. */
  said: { version: string | null; error: string | null; screen: string | null }
}

/** The report in plain text. Everything not written by us passes through the redactor. */
export async function writeReport(
  request: Poe2ReportRequest,
  facts: ReportFacts,
  identity: ReportIdentity,
  /** One that is sent says of the computer only the app's version, Windows's and the open screen. */
  isForSending = false
): Promise<WrittenReport> {
  const words = REPORT_WORDS[request.language]
  const windowErrors = request.includeFacts ? [...new Set(request.errors)].toReversed() : []
  const programErrors = request.includeFacts ? latestErrors(facts.errors, MAX_PROGRAM_ERRORS) : []
  const failures = [
    ...windowErrors.map((text) => ({ when: words.inWindow, text })),
    ...programErrors.map(({ at, text }) => ({ when: at ? localMinute(new Date(at)) : '?', text }))
  ].map(({ when, text }) => ({
    when,
    text: withoutCutEnds(shortenedForReport(text, MAX_ERROR_LENGTH))
  }))
  const messages = (request.conversation ?? []).map(({ from, text }) => ({
    speaker: from === 'person' ? words.person : REPORT_AIS[request.ai],
    text: wholeMessage(text)
  }))
  const item = request.item === null ? '' : itemForReport(request.item)
  const redact = createReportRedactor(
    identity,
    [
      request.happened,
      item,
      ...failures.map(({ text }) => text),
      ...messages.map(({ text }) => text)
    ],
    words.buildCode
  )
  /** The app keeps answering between one text and the next. */
  const inTurns = async <T>(
    entries: readonly T[],
    write: (entry: T) => string
  ): Promise<string> => {
    const lines: string[] = []
    for (const entry of entries) {
      lines.push(write(entry))
      await nextTurn()
    }
    return lines.join('\n\n')
  }
  const answer = (text: string): string => redact(text).trim() || words.noAnswer
  const clean: string[] = []
  const errors = await inTurns(failures, ({ when, text }) => {
    const minimal = minimalError(redact(text)).trim()
    clean.push(minimal)
    return `[${when}] ${minimal}`
  })
  const screen = request.includeFacts ? `${words.screen}: ${words.screens[request.screen]}` : null
  const summary = [
    `${words.title} · Path of Newbie\n${localMinute(facts.now)}`,
    `${words.kind}: ${words.kinds[request.kind]}`,
    section(words.happened[request.kind], answer(request.happened)),
    ...(screen === null
      ? []
      : [
          section(
            words.about,
            [
              `${words.version}: ${facts.version}`,
              `${words.system}: ${facts.system}`,
              screen,
              ...(isForSending
                ? []
                : [
                    words.memory(
                      gigabytes(facts.memoryBytes.total),
                      gigabytes(facts.memoryBytes.free),
                      gigabytes(facts.memoryBytes.app)
                    ),
                    `${words.language}: ${words.languageName}`,
                    `${words.ai}: ${REPORT_AIS[request.ai]}`
                  ])
            ].join('\n')
          )
        ]),
    ...(request.includeFacts ? [section(words.errors, errors || words.noErrors)] : [])
  ].join('\n\n')
  const extras: string[] = []
  if (item) {
    extras.push(section(words.item, redact(item).trim()))
  }
  if (request.includeBuild) {
    const build = facts.build === null ? words.noBuild : readableBuild(facts.build)
    extras.push(section(words.build, redact(build)))
  }
  if (request.conversation) {
    const said = await inTurns(
      messages,
      ({ speaker, text }) => `${speaker}: ${redact(text).trim()}`
    )
    extras.push(section(words.conversation, said || words.noConversation))
  }
  const chosen = extras.length > 0 ? extras.join('\n\n') : null
  const wasCut = summary.includes(CUT) || chosen?.includes(CUT)
  return {
    summary: wasCut ? `${summary}\n\n${words.cut}` : summary,
    extras: chosen,
    said: {
      version: request.includeFacts ? facts.version : null,
      error: errorIn(clean[0]),
      screen
    }
  }
}
