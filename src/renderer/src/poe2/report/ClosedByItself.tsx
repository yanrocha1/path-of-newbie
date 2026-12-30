import { useText } from '../i18n/use-text'
import { useDialog } from '../shell/dialog'
import { Icon } from '../shell/Icon'
import { crashTold, useMyReports } from './my-reports-store'
import { openDraftForCrash } from './report-draft'
import { REPORT_TEXT } from './report-words'
import { ReportDialog } from './ReportDialog'

/** The app was closed by a failure the last time. It only offers: nothing is written nor sent here. */
export function ClosedByItself(): React.JSX.Element | null {
  const { l } = useText()
  const { open } = useDialog()
  const hasCrashed = useMyReports((all) => all.hasCrashed)
  if (!hasCrashed) {
    return null
  }
  const title = l(REPORT_TEXT.crashedTitle)
  return (
    <div className="panel-notice">
      <section className="status-notice" aria-label={title}>
        <Icon name="bug" size={32} />
        <div>
          <h2>{title}</h2>
          <p>{l(REPORT_TEXT.crashedText)}</p>
        </div>
        <div className="campaign-answers">
          <button
            type="button"
            className="primary"
            onClick={() => {
              crashTold()
              openDraftForCrash(l(REPORT_TEXT.crashedStart))
              open({ title: l(REPORT_TEXT.tellUs), body: <ReportDialog /> })
            }}
          >
            {l(REPORT_TEXT.crashedTell)}
          </button>
          <button type="button" className="secondary" onClick={crashTold}>
            {l(REPORT_TEXT.crashedNo)}
          </button>
        </div>
      </section>
    </div>
  )
}
