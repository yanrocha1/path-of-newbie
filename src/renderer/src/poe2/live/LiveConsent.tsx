import { useState } from 'react'
import { useText } from '../i18n/use-text'
import { useDialog } from '../shell/dialog'
import { turnLive } from './live-store'
import { useBeside } from './play-beside'
import '../styles/poe2-live.css'

/** Shown before the app reads anything: the game's rules ask that the person knows. */
function LiveConsent(): React.JSX.Element {
  const { t } = useText()
  const { close } = useDialog()
  const [failed, setFailed] = useState(false)
  return (
    <div className="live-consent">
      <p>{t('liveWhat')}</p>
      <dl>
        <dt>{t('liveReads')}</dt>
        <dd>{t('liveReadsText')}</dd>
        <dt>{t('liveNever')}</dt>
        <dd>{t('liveNeverText')}</dd>
        <dt>{t('liveStays')}</dt>
        <dd>{t('liveStaysText')}</dd>
      </dl>
      {failed ? <p role="alert">{t('liveFailed')}</p> : null}
      <div className="campaign-answers">
        <button
          type="button"
          className="primary"
          onClick={() =>
            void turnLive(true).then((done) => {
              if (!done) {
                setFailed(true)
                return
              }
              // The same words as from the other way to turn it on: whom the app found.
              useBeside.setState({ turnedOn: true })
              close()
            })
          }
        >
          {t('liveTurnOn')}
        </button>
        <button type="button" className="quiet" onClick={close}>
          {t('notNow')}
        </button>
      </div>
    </div>
  )
}

export function useLiveConsent(): () => void {
  const { t } = useText()
  const { open } = useDialog()
  return () => open({ title: t('liveTitle'), body: <LiveConsent /> })
}
