import { useEffect, useState } from 'react'
import { useText, type Localized } from '../i18n/use-text'
import { useDialog } from '../shell/dialog'
import '../styles/poe2-report.css'
import { Button } from '../system/Button'
import { Moment } from '../system/Rows'
import { MyReports } from './MyReports'
import { useMyReports } from './my-reports-store'
import { forgetDoneDraft, openDraftFor, startNewDraft, useReportDraft } from './report-draft'
import { giveUpSending } from './report-steps'
import { REPORT_QUEUED, REPORT_TEXT } from './report-words'
import { ReportForm } from './ReportForm'
import { ReportPreview } from './ReportPreview'

/** It arrived, or it waits here and leaves by itself. */
function Done(props: {
  isQueued: boolean
  mine: React.ReactNode
  onNotice: (notice: Localized | null) => void
}): React.JSX.Element {
  const { t, l } = useText()
  const { close } = useDialog()
  const number = useReportDraft((draft) => draft.number)
  const wait = useMyReports(
    ({ reports }) => reports.find((report) => report.number === number)?.wait ?? null
  )
  const { isQueued, mine, onNotice } = props
  return (
    <div className="received">
      <Moment
        kind="empty"
        title={l(isQueued ? REPORT_TEXT.queued : REPORT_TEXT.sent)}
        text={l(isQueued ? REPORT_QUEUED[wait ?? 'strange'] : REPORT_TEXT.sentText)}
        action={
          <div className="buttons">
            <Button kind="main" onClick={close}>
              {t('close')}
            </Button>
            {isQueued ? (
              <Button onClick={() => void giveUpSending().then(onNotice)}>
                {l(REPORT_TEXT.giveUp)}
              </Button>
            ) : (
              <Button onClick={startNewDraft}>{l(REPORT_TEXT.another)}</Button>
            )}
            {mine}
          </div>
        }
      />
    </div>
  )
}

/** One field, and all of what goes a click away. Without an address to send to, it saves a file. */
export function ReportDialog({ problem }: { problem?: string }): React.JSX.Element {
  const { l } = useText()
  const { shown, isSeeing, done } = useReportDraft()
  const count = useMyReports(({ reports }) => reports.length)
  const hasNews = useMyReports(({ reports }) => reports.some(({ isNew }) => isNew))
  const [canSend, setCanSend] = useState(true)
  const [notice, setNotice] = useState<Localized | null>(null)
  const [isMine, setMine] = useState(false)
  useEffect(() => {
    openDraftFor(problem)
    return forgetDoneDraft
  }, [problem])
  useEffect(() => {
    void window.api.poe2Report.canSend().then(setCanSend, () => setCanSend(false))
  }, [])

  const go = (toMine: boolean): void => {
    setNotice(null)
    setMine(toMine)
  }
  const mine =
    count > 0 ? (
      <Button
        kind="word"
        className="mine"
        data-news={hasNews || undefined}
        onClick={() => go(true)}
      >
        {l(REPORT_TEXT.mine)} ({count})
      </Button>
    ) : null
  return (
    <div className="report">
      {isMine ? (
        <MyReports onBack={() => go(false)} onNotice={setNotice} />
      ) : done ? (
        <Done isQueued={done === 'queued'} mine={mine} onNotice={setNotice} />
      ) : shown && isSeeing ? (
        <ReportPreview report={shown} canSend={canSend} onNotice={setNotice} />
      ) : (
        <ReportForm canSend={canSend} onNotice={setNotice} mine={mine} />
      )}
      <p className="muted" role="status">
        {notice ? l(notice) : null}
      </p>
    </div>
  )
}
