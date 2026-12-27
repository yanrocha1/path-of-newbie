import { REPORT_LIMITS } from '../../../../shared/poe2/report'
import { useText, type Localized } from '../i18n/use-text'
import { editShown, useReportDraft, type ShownReport } from './report-draft'
import { ReportActions } from './ReportActions'
import { REPORT_TEXT } from './report-words'

type ReportPreviewProps = {
  report: ShownReport
  canSend: boolean
  onNotice: (notice: Localized | null) => void
}

/** All of what goes. What the person erases here is gone from what is sent, saved and copied alike. */
export function ReportPreview(props: ReportPreviewProps): React.JSX.Element {
  const { report, canSend, onNotice } = props
  const { l } = useText()
  const isBusy = useReportDraft((draft) => draft.isBusy)
  const { summary, extras, images } = report

  const copy = (): void => {
    void window.api.ui.writeClipboardText(summary).then(
      () => onNotice(REPORT_TEXT.copied),
      () => onNotice(REPORT_TEXT.failed)
    )
  }

  return (
    <>
      <p className="muted">{l(REPORT_TEXT.review)}</p>
      <textarea
        className="whole"
        aria-label={l(REPORT_TEXT.whole)}
        spellCheck={false}
        readOnly={isBusy}
        maxLength={REPORT_LIMITS.shownText}
        value={summary}
        onChange={(event) => editShown({ summary: event.target.value })}
      />
      {extras === null ? null : (
        <label>
          {l(REPORT_TEXT.extras)}
          <textarea
            className="extras"
            spellCheck={false}
            readOnly={isBusy}
            maxLength={REPORT_LIMITS.shownText}
            value={extras}
            onChange={(event) => editShown({ extras: event.target.value })}
          />
        </label>
      )}
      {images.length > 0 ? (
        <ul className="photos">
          {images.map((image, index) => (
            // They never change place here.
            // oxlint-disable-next-line react/no-array-index-key
            <li key={index}>
              <img src={image} alt={`${l(REPORT_TEXT.photo)} ${index + 1}`} />
            </li>
          ))}
        </ul>
      ) : null}
      <ReportActions canSend={canSend} onNotice={onNotice}>
        {canSend ? null : (
          <button type="button" className="secondary" onClick={copy}>
            {l(REPORT_TEXT.copy)}
          </button>
        )}
        <button
          type="button"
          className="quiet"
          disabled={isBusy}
          onClick={() => {
            onNotice(null)
            useReportDraft.setState({ isSeeing: false })
          }}
        >
          {l(REPORT_TEXT.back)}
        </button>
      </ReportActions>
    </>
  )
}
