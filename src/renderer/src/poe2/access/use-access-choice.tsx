import type { AiAccessMode } from '../../../../shared/poe2/ai-access'
import { useText, type TextKey } from '../i18n/use-text'
import { useDialog } from '../shell/dialog'
import { tellNotices, useAiAccessRead } from './ai-access-store'
import '../styles/poe2-access.css'

const SAID: readonly TextKey[] = ['accessFullWhat', 'accessFullRisk', 'accessFullStays']

function Warning(props: { onYes: () => Promise<void> }): React.JSX.Element {
  const { t } = useText()
  const { close } = useDialog()
  return (
    <div className="access-warning">
      {SAID.map((key) => (
        <p key={key}>{t(key)}</p>
      ))}
      <div className="access-buttons">
        <button type="button" className="secondary" onClick={close}>
          {t('accessCancel')}
        </button>
        <button
          type="button"
          className="primary"
          onClick={() => {
            close()
            void props.onYes()
          }}
        >
          {t('accessFullYes')}
        </button>
      </div>
    </div>
  )
}

/** Changes a mode, after what the person has to know once: what full access opens. */
export function useAccessChoice(
  change: (mode: AiAccessMode) => void | Promise<unknown>
): (mode: AiAccessMode) => void {
  const { t } = useText()
  const { open } = useDialog()
  const state = useAiAccessRead()
  return (mode) => {
    if (mode !== 'full-access' || state?.fullAccessTold) {
      void change(mode)
      return
    }
    open({
      title: t('accessFullTitle'),
      body: (
        <Warning
          onYes={async () => {
            await tellNotices(['full-access'])
            await change(mode)
          }}
        />
      )
    })
  }
}
