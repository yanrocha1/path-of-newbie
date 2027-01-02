import { useState } from 'react'
import { useText } from '../i18n/use-text'
import { openSettings } from '../settings/settings-place'
import { Icon } from '../shell/Icon'
import { useWindows } from './windows-store'

/** Pressed in the game, the key does nothing there, and nothing there says why. */
export function PanelKeyTaken(): React.JSX.Element | null {
  const { t } = useText()
  const panel = useWindows(({ state }) => (state?.panelKeyTaken ? state.panel : null))
  const [seen, setSeen] = useState<string | null>(null)
  if (!panel?.on || panel.shortcut === seen) {
    return null
  }
  const title = t('panelKeyTaken', { keys: panel.shortcut })
  return (
    <div className="panel-notice">
      <section className="status-notice" aria-label={title}>
        <Icon name="overview" size={32} />
        <div>
          <h2>{title}</h2>
          {t('panelKeyTakenText')}
        </div>
        <div className="campaign-answers">
          <button type="button" className="primary" onClick={() => openSettings('general')}>
            {t('panelKeyChoose')}
          </button>
          <button type="button" className="quiet" onClick={() => setSeen(panel.shortcut)}>
            {t('overHiddenOk')}
          </button>
        </div>
      </section>
    </div>
  )
}
