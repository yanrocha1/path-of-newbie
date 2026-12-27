import { Bug } from 'lucide-react'
import { useText } from '../i18n/use-text'
import { useDialog } from '../shell/dialog'
import { ReportDialog } from './ReportDialog'
import { useReportDraft } from './report-draft'
import { REPORT_TEXT } from './report-words'

/** Beside the gear. The dot says that the last report is still here, waiting to be tried again. */
export function BugButton(): React.JSX.Element {
  const { l } = useText()
  const { open } = useDialog()
  const isWaiting = useReportDraft((draft) => draft.notSent !== null)
  const label = l(isWaiting ? REPORT_TEXT.waiting : REPORT_TEXT.title)
  return (
    <button
      type="button"
      className="item square bug"
      aria-label={label}
      title={label}
      data-waiting={isWaiting ? '' : undefined}
      onClick={() => open({ title: l(REPORT_TEXT.title), body: <ReportDialog /> })}
    >
      <Bug size={19} aria-hidden />
    </button>
  )
}
