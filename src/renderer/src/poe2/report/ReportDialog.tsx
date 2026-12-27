import { useEffect, useState } from 'react'
import { CircleCheck } from 'lucide-react'
import { useText, type Localized } from '../i18n/use-text'
import { useDialog } from '../shell/dialog'
import '../styles/poe2-report.css'
import { forgetDoneDraft, openDraftFor, startNewDraft, useReportDraft } from './report-draft'
import { ReportForm } from './ReportForm'
import { ReportPreview } from './ReportPreview'
import { REPORT_TEXT } from './report-words'

function Received(): React.JSX.Element {
  const { t, l } = useText()
  const { close } = useDialog()
  return (
    <div className="received" role="status">
      <CircleCheck size={44} strokeWidth={1.5} aria-hidden />
      <p>{l(REPORT_TEXT.sent)}</p>
      <div className="buttons">
        <button type="button" className="primary" onClick={close}>
          {t('close')}
        </button>
        <button type="button" className="quiet" onClick={startNewDraft}>
          {l(REPORT_TEXT.another)}
        </button>
      </div>
    </div>
  )
}

/** One field, and all of what goes a click away. Without an address to send to, it saves a file. */
export function ReportDialog({ problem }: { problem?: string }): React.JSX.Element {
  const { l } = useText()
  const { shown, isSeeing, isSent } = useReportDraft()
  const [canSend, setCanSend] = useState<boolean | null>(null)
  const [notice, setNotice] = useState<Localized | null>(null)
  useEffect(() => {
    openDraftFor(problem)
    return forgetDoneDraft
  }, [problem])
  useEffect(() => {
    void window.api.poe2Report.canSend().then(setCanSend, () => setCanSend(false))
  }, [])

  if (canSend === null) {
    return <div className="report" />
  }
  return (
    <div className="report">
      {isSent ? (
        <Received />
      ) : shown && isSeeing ? (
        <ReportPreview report={shown} canSend={canSend} onNotice={setNotice} />
      ) : (
        <ReportForm canSend={canSend} onNotice={setNotice} />
      )}
      <p className="muted" role="status">
        {notice && !isSent ? l(notice) : null}
      </p>
    </div>
  )
}
