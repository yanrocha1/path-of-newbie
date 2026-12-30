import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import type { Poe2MyReport, Poe2ReportKind, Poe2ReportWait } from '../../../shared/poe2/report'
import {
  asState,
  isReportSecret,
  type ReportState
} from '../../../shared/poe2/report/report-status'
import { isReportNumber, REPORT_KINDS } from '../../../shared/poe2/report/sent-report'
import { isMissing, readText, whileHeld, writeWhole } from '../saved-data/held-files'

/** Not in the safe copies: it has the secrets, and what the person wrote and may want erased. */
export const REPORTS_FOLDER = 'poe2-reports'
const LIST = 'list.json'

export type KeptReport = {
  number: string
  /** Opens what the owner wrote about this one report. It never leaves with the report. */
  secret: string
  at: number
  kind: Poe2ReportKind
  start: string
  /** Null once it arrived. */
  queue: { wait: Poe2ReportWait | null; next: number } | null
  state: ReportState
  isNew: boolean
  /** The service no longer has it, or never knew its secret. */
  isClosed: boolean
}
export type KeptReports = {
  askedAt: number
  reports: KeptReport[]
  /** The person gave up on these, and their files may still be here: they never come back. */
  gone: string[]
}
/** `isDraft`: the app stopped before the file had its name, so it may be only half of one. */
export type LooseFile = { number: string; at: number; isDraft: boolean }
export const noReports = (): KeptReports => ({ askedAt: 0, reports: [], gone: [] })

const START_LENGTH = 90

/** One that was pressed and did not leave yet. */
export function waitingReport(
  report: Pick<KeptReport, 'number' | 'secret' | 'at' | 'kind' | 'start'>,
  next: number
): KeptReport {
  return {
    ...report,
    start: report.start.replace(/\s+/g, ' ').trim().slice(0, START_LENGTH),
    queue: { wait: null, next },
    state: { seen: false, fixed: null, answer: null },
    isNew: false,
    isClosed: false
  }
}

const WAITS: readonly unknown[] = ['offline', 'slow', 'hour', 'full', 'strange']

function asKept(value: unknown): KeptReport | null {
  const { number, secret, at, kind, start, queue, state, isNew, isClosed } = Object(value)
  const known = asState(state)
  const kindOf = REPORT_KINDS.find((one) => one === kind)
  if (!isReportNumber(number) || !isReportSecret(secret) || !known || !kindOf) {
    return null
  }
  return {
    number,
    secret,
    at: Number(at) || 0,
    kind: kindOf,
    start: String(start),
    queue: queue
      ? { wait: WAITS.includes(queue.wait) ? queue.wait : null, next: Number(queue.next) || 0 }
      : null,
    state: known,
    isNew: isNew === true,
    isClosed: isClosed === true
  }
}

export function asShown({ queue, state, ...kept }: KeptReport): Poe2MyReport {
  const { number, at, kind, start, isNew } = kept
  const { seen, fixed, answer } = state
  const told = fixed ? 'fixed' : answer ? 'answered' : seen ? 'seen' : 'arrived'
  return {
    number,
    at,
    kind,
    start,
    state: queue ? 'queued' : told,
    wait: queue?.wait ?? null,
    fixed,
    answer,
    isNew
  }
}

/** The list, and beside it each report that still waits, exactly as it will leave. */
export function reportsShelf(folder: () => string) {
  const place = (name: string): string => path.join(folder(), REPORTS_FOLDER, name)
  return {
    async load(): Promise<KeptReports> {
      try {
        const { askedAt, reports, gone } = Object(JSON.parse(await readText(place(LIST))))
        return {
          askedAt: Number(askedAt) || 0,
          reports: (Array.isArray(reports) ? reports : []).flatMap((one) => asKept(one) ?? []),
          gone: (Array.isArray(gone) ? gone : []).filter(isReportNumber)
        }
      } catch (error) {
        if (isMissing(error) || error instanceof SyntaxError) {
          return noReports()
        }
        throw error
      }
    },
    save: (list: KeptReports): Promise<void> => writeWhole(place(LIST), JSON.stringify(list)),
    async files(): Promise<LooseFile[]> {
      const names = await readdir(place('.')).catch((error: unknown) => {
        if (isMissing(error)) {
          return []
        }
        throw error
      })
      const ours = names.flatMap((name) => {
        const { name: number, ext } = path.parse(name)
        const isDraft = ext === '.tmp'
        return isReportNumber(number) && (isDraft || ext === '.report')
          ? [{ name, number, isDraft }]
          : []
      })
      return Promise.all(
        ours.map(async ({ name, number, isDraft }) => {
          const { mtimeMs } = await stat(place(name))
          return { number, isDraft, at: Math.round(mtimeMs) }
        })
      )
    },
    async put(number: string, bytes: Uint8Array): Promise<void> {
      await mkdir(place('.'), { recursive: true })
      await whileHeld(() => writeFile(place(`${number}.tmp`), bytes))
      await whileHeld(() => rename(place(`${number}.tmp`), place(`${number}.report`)))
    },
    bytes: async (number: string, isDraft = false): Promise<Uint8Array | null> =>
      whileHeld(() => readFile(place(`${number}.${isDraft ? 'tmp' : 'report'}`))).then(
        (read) => new Uint8Array(read),
        (error: unknown) => {
          if (isMissing(error)) {
            return null
          }
          throw error
        }
      ),
    async drop(number: string): Promise<void> {
      await whileHeld(() => rm(place(`${number}.report`), { force: true }))
      await whileHeld(() => rm(place(`${number}.tmp`), { force: true }))
    },
    clear: (): Promise<void> => whileHeld(() => rm(place('.'), { recursive: true, force: true }))
  }
}
export type ReportsShelf = ReturnType<typeof reportsShelf>
