import { useText } from '../i18n/use-text'
import { Icon } from '../shell/Icon'
import { letAiKnow, useLive } from './live-store'

/** For who turned the game's log on when the app still said that the AI would not be told: until they
 *  answer, it is not. */
export function LiveAiNotice(): React.JSX.Element | null {
  const { t } = useText()
  const isAsked = useLive(
    ({ state }) => state?.on === true && !state.untold && state.ai === 'unasked'
  )
  if (!isAsked) {
    return null
  }
  return (
    <div className="panel-notice">
      <section className="status-notice" aria-label={t('liveAiAsk')}>
        <Icon name="overview" size={32} />
        <div>
          <h2>{t('liveAiAsk')}</h2>
          {t('liveStaysText')}
        </div>
        <div className="campaign-answers">
          <button type="button" className="primary" onClick={() => void letAiKnow(true)}>
            {t('liveAiYes')}
          </button>
          <button type="button" className="quiet" onClick={() => void letAiKnow(false)}>
            {t('liveAiNo')}
          </button>
        </div>
      </section>
    </div>
  )
}
