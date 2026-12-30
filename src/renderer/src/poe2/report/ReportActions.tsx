import type { ReactNode } from 'react'
import { useText, type Localized } from '../i18n/use-text'
import { Button } from '../system/Button'
import { useReportDraft } from './report-draft'
import { saveReport, sendReport } from './report-steps'
import { REPORT_TEXT } from './report-words'

type ReportActionsProps = {
  canSend: boolean
  /** The voice is still becoming text, or the app is being photographed. */
  isHeld?: boolean
  /** All of the report is in sight, so it can also be saved from here. */
  isWhole?: boolean
  onNotice: (notice: Localized | null) => void
  /** What gives way to the main button. */
  children: ReactNode
}

/** The way out of both steps: send, or save where there is nowhere to send to. */
export function ReportActions(props: ReportActionsProps): React.JSX.Element {
  const { canSend, isHeld = false, isWhole = false, onNotice } = props
  const { l } = useText()
  const { happened, photos, isBusy, notSent } = useReportDraft()
  const isEmpty = happened.trim() === '' && photos.length === 0
  const act = (step: () => Promise<Localized | null>): void => {
    onNotice(null)
    void step().then(onNotice)
  }
  return (
    <>
      {notSent ? (
        <p className="not-sent" role="alert">
          {l(REPORT_TEXT[notSent])}
        </p>
      ) : null}
      <footer>
        {canSend ? (
          <Button
            kind="main"
            disabled={isHeld}
            waiting={isBusy}
            onClick={() => (isEmpty ? onNotice(REPORT_TEXT.empty) : act(sendReport))}
          >
            {l(isBusy ? REPORT_TEXT.sending : notSent ? REPORT_TEXT.retry : REPORT_TEXT.send)}
          </Button>
        ) : null}
        {!canSend || notSent || isWhole ? (
          <Button
            kind={canSend ? 'plain' : 'main'}
            disabled={isBusy || isHeld}
            onClick={() => act(saveReport)}
          >
            {l(REPORT_TEXT.save)}
          </Button>
        ) : null}
        {props.children}
      </footer>
    </>
  )
}
