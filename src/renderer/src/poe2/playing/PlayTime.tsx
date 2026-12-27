import { useText } from '../i18n/use-text'
import { useLive } from '../live/live-store'
import { useIsInGame } from './live-character'

/** For how long the person is at this level, and since when they play today. What the app cannot tell
 *  is left out, and all of it with the build of another character. Only in the app's own window. */
export function PlayTime(): React.JSX.Element | null {
  const { t } = useText()
  const time = useLive(({ state }) => state?.playTime)
  const isInGame = useIsInGame()
  if (!time || !isInGame) {
    return null
  }
  const { level, since, isOpen } = time
  const [h, m] = [Math.floor((level ?? 0) / 60), (level ?? 0) % 60]
  const spent = h > 0 ? t('timeHours', { h, m }) : m > 0 ? t('timeMinutes', { m }) : t('timeShort')
  const last = isOpen ? since && t('timeToday', { hour: since }) : t('timeStopped')
  // Closed, and nothing to say of the level: there is no time to show.
  return level === null && !isOpen ? null : (
    <p className="pl-time">
      {level === null ? null : (
        <>
          <span>
            {[t('timeAtLevel', { time: spent }), last && '·'].filter(Boolean).join(' ')}
          </span>{' '}
        </>
      )}
      {last ? <span>{last}</span> : null}
    </p>
  )
}
