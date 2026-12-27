import { useText } from '../i18n/use-text'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { openSettings } from '../settings/settings-place'
import { Icon } from '../shell/Icon'

/** Brings the person to the switch itself, once the page is drawn. */
function showSwitch(): void {
  openSettings('general')
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      const found = document.getElementById('settings-spoilers')
      found?.scrollIntoView({ block: 'center' })
      found?.focus()
    })
  )
}

/** Says whether names of places show. The one switch is in the settings. */
export function SpoilerState(): React.JSX.Element {
  const { t } = useText()
  const spoilers = usePoe2Preferences((state) => state.spoilers)
  return (
    <button
      type="button"
      className="lv-spoilers"
      data-on={spoilers || undefined}
      title={t('levelSpoilersChange')}
      onClick={showSwitch}
    >
      <Icon name={spoilers ? 'overview' : 'locked'} size={16} inherit />
      {t(spoilers ? 'withSpoilers' : 'withoutSpoilers')}
    </button>
  )
}
