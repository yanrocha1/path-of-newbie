import { newReportSecret } from '../../../shared/poe2/report/report-status'
import { unpackReport } from '../../../shared/poe2/report/sent-report'
import { waitingReport, type KeptReports, type LooseFile, type ReportsShelf } from './my-reports'
import { happenedIn } from './report-words'

async function recover(shelf: ReportsShelf, all: KeptReports, file: LooseFile): Promise<boolean> {
  const { number, at, isDraft } = file
  const listed = all.reports.find((one) => one.number === number)
  if (listed?.queue) {
    return false
  }
  // It arrived, or the person gave up on it, and the app stopped before its file was erased.
  const isDone = listed !== undefined || all.gone.includes(number)
  const bytes = isDone ? null : await shelf.bytes(number, isDraft)
  const report = bytes && unpackReport(bytes)
  if (!bytes || !report?.about || report.id !== number) {
    await shelf.drop(number)
    return false
  }
  if (isDraft) {
    await shelf.put(number, bytes)
  }
  const { kind } = report.about
  const start = happenedIn(report.text, kind)
  all.reports.push(waitingReport({ number, secret: newReportSecret(), at, kind, start }, 0))
  return true
}

/** The app may stop between the file of a report and the list. The person had already pressed Send, so
 *  what only the file tells goes back to the list, and leaves with its own number: never twice. */
export async function recoverReports(shelf: ReportsShelf, all: KeptReports): Promise<void> {
  let hasMore = false
  // The whole ones first: they win over a draft of the same report.
  const files = (await shelf.files()).toSorted((a, b) => Number(a.isDraft) - Number(b.isDraft))
  for (const file of files) {
    try {
      hasMore = (await recover(shelf, all, file)) || hasMore
    } catch (error) {
      // Held by another program: the next opening tries again.
      console.error('[poe2] a report left behind was not read', error)
    }
  }
  if (hasMore) {
    all.reports.sort((a, b) => b.at - a.at)
    await shelf.save(all)
  }
}
