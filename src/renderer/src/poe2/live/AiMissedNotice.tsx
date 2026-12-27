import { useState } from 'react'
import { useText } from '../i18n/use-text'
import { THINGS } from '../ready-to-play/things'
import { Icon } from '../shell/Icon'
import { letAiKnow, useLive } from './live-store'

/** The AI needed the person's character to answer, and it is turned off: the button that turns it on,
 *  right by the answer. */
export function AiMissedNotice(): React.JSX.Element | null {
  const { t } = useText()
  const { isMissed, follows } = {
    isMissed: useLive(({ state }) => state?.aiMissed === true),
    follows: useLive(({ state }) => state?.on === true)
  }
  const [isPutAway, setPutAway] = useState(false)
  const [failed, setFailed] = useState(false)
  if (!isMissed || isPutAway) {
    return null
  }
  return (
    <div className="panel-notice">
      <section className="status-notice" aria-label={t('readyAiMissed')}>
        <Icon name="overview" size={32} />
        <div>
          <h2>{t('readyAiMissed')}</h2>
          {t(follows ? 'liveAiText' : THINGS.follow.gain)}
          {failed ? <p role="alert">{t('liveFailed')}</p> : null}
        </div>
        <div className="campaign-answers">
          <button
            type="button"
            className="primary"
            onClick={() =>
              void (follows ? letAiKnow(true) : THINGS.follow.turn(true)).then((done) =>
                setFailed(!done)
              )
            }
          >
            {t('liveTurnOn')}
          </button>
          <button type="button" className="quiet" onClick={() => setPutAway(true)}>
            {t('notNow')}
          </button>
        </div>
      </section>
    </div>
  )
}
