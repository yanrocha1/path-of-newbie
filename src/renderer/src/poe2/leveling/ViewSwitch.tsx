import type { TextKey } from '../i18n/texts'
import { useText } from '../i18n/use-text'
import {
  updatePreferences,
  usePoe2Preferences,
  type LevelingView
} from '../preferences/preferences-store'
import { Icon, type IconName } from '../shell/Icon'
import '../styles/poe2-leveling-list.css'

const VIEWS = [
  { id: 'road', label: 'levelViewRoad', hint: 'levelViewRoadHint', icon: 'otherWay' },
  { id: 'list', label: 'levelViewList', hint: 'levelViewListHint', icon: 'list' }
] as const satisfies readonly {
  id: LevelingView
  label: TextKey
  hint: TextKey
  icon: IconName
}[]

/** The two ways to see the same plan; the app remembers which. */
export function ViewSwitch(): React.JSX.Element {
  const { t } = useText()
  const view = usePoe2Preferences((state) => state.levelingView)
  return (
    <div className="choices lv-views" role="group" aria-label={t('levelViews')}>
      {VIEWS.map(({ id, label, hint, icon }) => (
        <button
          key={id}
          type="button"
          data-view={id}
          aria-pressed={view === id}
          title={t(hint)}
          onClick={() => updatePreferences({ levelingView: id })}
        >
          <Icon name={icon} size={16} inherit />
          <span>{t(label)}</span>
        </button>
      ))}
    </div>
  )
}
