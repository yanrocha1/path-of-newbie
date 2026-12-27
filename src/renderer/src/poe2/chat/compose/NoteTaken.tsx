import { useEffect } from 'react'
import { useText } from '../../i18n/use-text'
import { openSettings } from '../../settings/settings-place'
import { useNoteTaken } from '../notebook'

const SAYS = { kept: 'noteTaken', full: 'noteNotTaken', never: 'noteNeverKept' } as const
const SHOWN_MS = 12_000

/** Says once that the notebook changed, and leads to it. */
export function NoteTaken(): React.JSX.Element | null {
  const { t } = useText()
  const taken = useNoteTaken((state) => state.taken)
  useEffect(() => {
    if (taken === null) {
      return
    }
    const later = setTimeout(() => useNoteTaken.setState({ taken: null }), SHOWN_MS)
    return () => clearTimeout(later)
  }, [taken])
  return taken === null ? null : (
    <p className="note-taken" role="status">
      <span>{t(SAYS[taken])}</span>
      <button
        type="button"
        onClick={() => {
          useNoteTaken.setState({ taken: null })
          openSettings('notebook')
        }}
      >
        {t('noteSee')}
      </button>
    </p>
  )
}
