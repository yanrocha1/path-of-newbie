import type { TextKey } from '../i18n/texts'
import { useText } from '../i18n/use-text'
import {
  updatePreferences,
  usePoe2Preferences,
  type LevelingView
} from '../preferences/preferences-store'
import { Choice } from '../system/Choice'

const VIEWS = [
  { value: 'road', name: 'levelViewRoad' },
  { value: 'list', name: 'levelViewList' }
] as const satisfies readonly { value: LevelingView; name: TextKey }[]

/** The two ways to see the same plan; the app remembers which. */
export function ViewSwitch(): React.JSX.Element {
  const { t } = useText()
  const view = usePoe2Preferences((state) => state.levelingView)
  return (
    <Choice
      label={t('levelViews')}
      options={VIEWS.map(({ value, name }) => ({ value, name: t(name) }))}
      value={view}
      onChange={(levelingView) => updatePreferences({ levelingView })}
    />
  )
}
