import type { Poe2ReportMessage } from '../../../../shared/poe2/report'
import type { Localized } from '../i18n/use-text'
import { readConversation } from './read-conversation'
import { useLastCopied } from '../copied-item/last-copied'
import { changeDraft, takesItem, useReportDraft, type ShownReport } from './report-draft'
import { REPORT_TEXT } from './report-words'
import { requestReport } from './request-report'

/** Has it written, unless it already is. Says why when it cannot be. */
async function write(): Promise<ShownReport | Localized> {
  const { card } = useLastCopied.getState()
  const itemId = takesItem(useReportDraft.getState()) ? (card?.id ?? null) : null
  const before = useReportDraft.getState()
  if (before.shown && before.itemId === itemId) {
    return before.shown
  }
  if (before.shown) {
    // Another item was copied since it was written.
    changeDraft({})
  }
  const draft = useReportDraft.getState()
  let conversation: Poe2ReportMessage[] | null = null
  try {
    conversation = draft.conversation ? await readConversation() : null
  } catch {
    return REPORT_TEXT.conversationFailed
  }
  const report = await requestReport(draft, conversation, itemId && card ? card.text : null)
  if (!report.ok) {
    return report.reason === 'image' ? REPORT_TEXT.imageBad : REPORT_TEXT.failed
  }
  useReportDraft.setState({ shown: report, itemId })
  return report
}

/** One step at a time; the fields stay closed meanwhile, so what goes is what is on the screen. */
async function step(
  act: (report: ShownReport) => Promise<Localized | null>
): Promise<Localized | null> {
  if (useReportDraft.getState().isBusy) {
    return null
  }
  useReportDraft.setState({ isBusy: true, notSent: null })
  try {
    const report = await write()
    if (!('ok' in report)) {
      return report
    }
    if (useReportDraft.getState().mustSee) {
      useReportDraft.setState({ mustSee: false, isSeeing: true })
      return REPORT_TEXT.seeAgain
    }
    return await act(report)
  } catch {
    return REPORT_TEXT.failed
  } finally {
    useReportDraft.setState({ isBusy: false })
  }
}

/** Another report was written since, as by a window opened again: this one is written once more. */
function expired(): Localized {
  useReportDraft.setState(({ hasEdits }) => ({ shown: null, mustSee: hasEdits, hasEdits: false }))
  return REPORT_TEXT.failed
}

export const seeReport = (): Promise<Localized | null> =>
  step(async () => {
    useReportDraft.setState({ isSeeing: true })
    return null
  })

export const sendReport = (): Promise<Localized | null> =>
  step(async ({ id, summary, extras }) => {
    const { number } = useReportDraft.getState()
    const outcome = await window.api.poe2Report.send({ id, summary, extras, number })
    if (outcome === 'expired') {
      return expired()
    }
    useReportDraft.setState(
      outcome === 'sent' || outcome === 'queued'
        ? { done: outcome, isSeeing: false }
        : { notSent: outcome }
    )
    return null
  })

export const saveReport = (): Promise<Localized | null> =>
  step(async ({ id, summary, extras }) => {
    const outcome = await window.api.poe2Report.save({ id, summary, extras })
    if (outcome === 'expired') {
      return expired()
    }
    if (outcome === 'saved') {
      useReportDraft.setState({ isSaved: true })
      return REPORT_TEXT.saved
    }
    return outcome === 'failed' ? REPORT_TEXT.failed : null
  })

/** Takes it out of the queue, and it is again only a draft. */
export async function giveUpSending(): Promise<Localized | null> {
  const isOut = await window.api.poe2Report
    .cancel(useReportDraft.getState().number)
    .catch(() => false)
  if (isOut) {
    // Another number: this one could still be on its way when the person presses again.
    changeDraft({})
    useReportDraft.setState({ done: null })
  }
  return isOut ? null : REPORT_TEXT.tooLate
}
