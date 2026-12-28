import { useText } from '../i18n/use-text'
import { useLive } from '../live/live-store'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { useIsInGame } from './live-character'
import '../styles/poe2-last-map.css'

/** How the last map of the endgame went. Quiet, and only where there is room for one more line. */
export function LastMap(): React.JSX.Element | null {
  const { t } = useText()
  const last = useLive(({ state }) => state?.maps?.[0])
  const isWanted = usePoe2Preferences(({ lastMap }) => lastMap)
  const isInGame = useIsInGame()
  if (!last || !isWanted || !isInGame || (last.minutes === null && last.deaths === null)) {
    return null
  }
  const { minutes, deaths } = last
  const [h, m] = [Math.floor((minutes ?? 0) / 60), (minutes ?? 0) % 60]
  const time =
    minutes === null
      ? t('mapNoTime')
      : h > 0
        ? t('timeHours', { h, m })
        : m > 0
          ? t('timeMinutes', { m })
          : t('timeShort')
  const died =
    deaths === null
      ? t('mapDeathsUnknown')
      : deaths === 0
        ? t('mapNoDeath')
        : deaths === 1
          ? t('mapDeath')
          : t('mapDeaths', { n: deaths })
  return <p className="pl-time pl-last-map">{t('mapLast', { how: [time, died].join(', ') })}</p>
}
