import type { Poe2MyReport, Poe2ReportKind, Poe2ReportSent } from '../../../shared/poe2/report'
import {
  asState,
  lockOf,
  newReportSecret,
  STATUS_LIMITS,
  STATUS_TYPE
} from '../../../shared/poe2/report/report-status'
import { packReport } from '../../../shared/poe2/report/pack-report'
import {
  isTooBig,
  unpackReport,
  type SentAbout,
  type SentReport
} from '../../../shared/poe2/report/sent-report'
import { asShown, type KeptReport, type KeptReports, type ReportsShelf } from './my-reports'
import { createReportSender, postToService, type ReportOutcome } from './report-send'

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR
export const ASK_EVERY_MS = 6 * HOUR
/** Opening the list again right away asks nothing. */
const LOOK_EVERY_MS = MINUTE
const KEPT_BY_SERVICE_MS = 90 * DAY
const MOST_WAITING = 10
const MOST_KEPT = 50
const START_LENGTH = 90

const TRY_AGAIN_MS = {
  offline: MINUTE,
  slow: 5 * MINUTE,
  strange: 15 * MINUTE,
  hour: HOUR,
  full: HOUR,
  refused: 6 * HOUR
}

export type ReportToKeep = Omit<SentReport, 'about'> & {
  about: Omit<SentAbout, 'lock'>
  start: string
}

type Outside = {
  shelf: ReportsShelf
  address: string
  isOnline: () => boolean
  tell: (reports: Poe2MyReport[]) => void
  now?: () => number
  patienceMs?: number
}

/** What the person sent and what still waits. Everything here was already pressed: nothing enters the
 *  queue by itself. */
export function createReportDesk({
  shelf,
  address,
  isOnline,
  tell,
  now = Date.now,
  patienceMs
}: Outside) {
  const send = createReportSender(address, patienceMs)
  const questions = new URL('/situacao', address).href
  let list: KeptReports | null = null
  let loading: Promise<KeptReports> | null = null
  let saving: Promise<void> = Promise.resolve()
  let asking: Promise<void> | null = null
  const leaving = new Set<string>()
  /** Grows when the person has everything forgotten: what was on its way then writes nothing. */
  let life = 0

  const ready = async (): Promise<KeptReports> =>
    (list ??= await (loading ??= shelf.load().finally(() => (loading = null))))
  const find = (number: string): KeptReport | undefined =>
    list?.reports.find((one) => one.number === number)
  const shown = (): Poe2MyReport[] => (list?.reports ?? []).map(asShown)

  /** One after the other: two at once would end with the older one on the disk. */
  function save(): Promise<void> {
    const born = life
    const next = saving
      .catch(() => undefined)
      .then(() => (list && born === life ? shelf.save(list) : undefined))
    saving = next
    return next
  }
  async function changed(): Promise<void> {
    tell(shown())
    await save().catch((error: unknown) => {
      console.error('[poe2] the list of reports was not kept', error)
    })
  }

  function forgetOldest(all: KeptReports): void {
    const done = all.reports.filter(({ queue }) => !queue)
    const over = new Set(done.slice(MOST_KEPT).map(({ number }) => number))
    all.reports = all.reports.filter(({ number }) => !over.has(number))
  }

  async function leave(kept: KeptReport, report: SentReport): Promise<ReportOutcome> {
    const { number } = kept
    leaving.add(number)
    try {
      const outcome = await send(report)
      const still = find(number)
      if (!still?.queue) {
        return outcome
      }
      if (outcome === 'sent') {
        still.queue = null
        await changed()
        await shelf.drop(number).catch(() => undefined)
      } else if (outcome !== 'big') {
        const wait = outcome === 'refused' ? 'strange' : outcome
        still.queue = { wait, next: now() + TRY_AGAIN_MS[outcome] }
        await changed()
      }
      return outcome
    } finally {
      leaving.delete(number)
    }
  }

  async function remove(number: string): Promise<void> {
    if (list) {
      list.reports = list.reports.filter((one) => one.number !== number)
    }
    await changed()
    await shelf.drop(number).catch(() => undefined)
  }

  async function keep(report: ReportToKeep, secret: string): Promise<SentReport | null> {
    const { start, ...sent } = report
    const whole = { ...sent, about: { ...report.about, lock: await lockOf(secret) } }
    const bytes = packReport(whole)
    if (isTooBig(bytes)) {
      return null
    }
    const all = await ready()
    const kind: Poe2ReportKind = report.about.kind
    all.reports.unshift({
      number: report.id,
      secret,
      at: now(),
      kind,
      start: start.replace(/\s+/g, ' ').trim().slice(0, START_LENGTH),
      queue: { wait: null, next: now() + 5 * MINUTE },
      state: { seen: false, fixed: null, answer: null },
      isNew: false,
      isClosed: false
    })
    forgetOldest(all)
    await shelf.put(report.id, bytes)
    if (!find(report.id)) {
      await shelf.drop(report.id)
    }
    await save()
    return whole
  }

  async function open(kept: KeptReport): Promise<SentReport | null> {
    const bytes = await shelf.bytes(kept.number)
    return bytes && unpackReport(bytes)
  }

  /** The answer of a press: what waits is `queued`, and the person hears of it. */
  async function press(report: ReportToKeep): Promise<Poe2ReportSent> {
    const all = await ready().catch(() => null)
    const before = find(report.id)
    if (before && !before.queue) {
      return 'sent'
    }
    if (!before && all && all.reports.filter(({ queue }) => queue).length >= MOST_WAITING) {
      return 'crowded'
    }
    const secret = before?.secret ?? newReportSecret()
    let whole: SentReport | null
    let isKept = true
    try {
      whole = before ? await open(before) : null
      if (before && !whole) {
        await remove(report.id)
      }
      whole ??= await keep(report, secret)
    } catch (error) {
      console.error('[poe2] a report was not kept to wait', error)
      isKept = false
      const { start: _start, ...sent } = report
      whole = { ...sent, about: { ...report.about, lock: await lockOf(secret) } }
    }
    if (!whole) {
      return 'big'
    }
    const kept = find(report.id)
    const outcome = kept ? await leave(kept, whole) : await send(whole)
    if (outcome === 'sent') {
      return 'sent'
    }
    if (outcome === 'big' || outcome === 'refused') {
      await remove(report.id)
      return outcome
    }
    if (!isKept) {
      await remove(report.id)
      return 'unkept'
    }
    return 'queued'
  }

  async function sendWaiting(): Promise<void> {
    const { reports } = await ready()
    // The oldest first, as they were pressed.
    for (const kept of reports.toReversed()) {
      if (!isOnline()) {
        return
      }
      // Asked again each time: the person may have given up on it meanwhile.
      const due = find(kept.number)?.queue
      if (!due || leaving.has(kept.number)) {
        continue
      }
      if (due.next > now() && due.wait !== 'offline') {
        continue
      }
      const report = await open(kept)
      if (!report) {
        await remove(kept.number)
      } else if (find(kept.number)?.queue && !leaving.has(kept.number)) {
        await leave(kept, report)
      }
    }
  }

  const isOpen = ({ queue, state, isClosed, at }: KeptReport): boolean =>
    !queue && !isClosed && state.fixed === null && now() - at < KEPT_BY_SERVICE_MS

  async function ask(every: number): Promise<void> {
    const all = await ready()
    const open = all.reports.filter(isOpen).slice(0, STATUS_LIMITS.asks)
    // A clock set back must not silence it for good.
    const since = Math.abs(now() - all.askedAt)
    if (open.length === 0 || since < every || !isOnline()) {
      return
    }
    all.askedAt = now()
    const asks = open.map(({ number: id, secret }) => ({ id, secret }))
    const question = new TextEncoder().encode(JSON.stringify({ v: 1, asks }))
    const { outcome, body } = await postToService(questions, STATUS_TYPE, question, patienceMs)
    const answers = outcome === 'sent' && Array.isArray(body.reports) ? body.reports : []
    if (answers.length === open.length) {
      open.forEach((kept, index) => {
        const state = asState(answers[index])
        if (answers[index] === null) {
          kept.isClosed = true
        } else if (state) {
          // Only seen says nothing the person could read, so it calls nobody.
          const isNews = state.fixed !== kept.state.fixed || state.answer !== kept.state.answer
          kept.isNew ||= isNews && (state.fixed !== null || state.answer !== null)
          kept.state = state
        }
      })
    }
    await changed()
  }
  const askOnce = (every: number): Promise<void> =>
    (asking ??= ask(every).finally(() => (asking = null)))

  return {
    press,
    async mine(): Promise<Poe2MyReport[]> {
      await ready()
      return shown()
    },
    async look(): Promise<Poe2MyReport[]> {
      const all = await ready()
      await askOnce(LOOK_EVERY_MS)
      // What is new is still marked in this answer, and in no other.
      const seen = shown()
      if (all.reports.some(({ isNew }) => isNew)) {
        all.reports.forEach((one) => (one.isNew = false))
        await changed()
      }
      return seen
    },
    async cancel(number: string): Promise<boolean> {
      await ready()
      if (leaving.has(number) || !find(number)?.queue) {
        return false
      }
      await remove(number)
      return true
    },
    /** Called every minute; most times there is nothing to do. */
    async tick(): Promise<void> {
      await sendWaiting()
      await askOnce(ASK_EVERY_MS)
    },
    async forget(): Promise<boolean> {
      life += 1
      list = { askedAt: 0, reports: [] }
      tell([])
      await saving.catch(() => undefined)
      await shelf.clear()
      return true
    }
  }
}
export type ReportDesk = ReturnType<typeof createReportDesk>
