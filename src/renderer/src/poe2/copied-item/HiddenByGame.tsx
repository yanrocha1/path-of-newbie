import { useText } from '../i18n/use-text'
import { changeWindows, useWindows } from '../windows/windows-store'
import { useItemHere } from './use-item-here'

/** With the answer the person did not see over the game: why, and what to change there. */
export function HiddenByGame(): React.JSX.Element | null {
  const { t } = useText()
  const isHidden = useWindows(({ state }) => state?.overHidden === true)
  return useItemHere() && isHidden ? (
    <div className="panel-notice copied-hidden">
      <p>{t('overHidden')}</p>
      <button
        type="button"
        onClick={() => void changeWindows({ name: 'overHidden', value: false })}
      >
        {t('overHiddenOk')}
      </button>
    </div>
  ) : null
}
