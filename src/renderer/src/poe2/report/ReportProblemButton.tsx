import { useText } from '../i18n/use-text'
import { useDialog } from '../shell/dialog'
import { ReportDialog } from './ReportDialog'
import { REPORT_TEXT } from './report-words'

type ReportProblemButtonProps = {
  className?: string
  /** The error this button sits beside, in the program's own words. */
  problem?: string
}

/** Opens the problem report. It needs nothing around it but the app's dialog. */
export function ReportProblemButton({
  className = 'action',
  problem
}: ReportProblemButtonProps): React.JSX.Element {
  const { l } = useText()
  const { open } = useDialog()
  return (
    <button
      type="button"
      className={className}
      onClick={() =>
        open({ title: l(REPORT_TEXT.tellUs), body: <ReportDialog problem={problem} /> })
      }
    >
      {l(REPORT_TEXT.title)}
    </button>
  )
}
