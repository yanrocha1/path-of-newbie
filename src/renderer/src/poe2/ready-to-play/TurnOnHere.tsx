import { useState } from 'react'
import { useText } from '../i18n/use-text'
import { THINGS, type ThingId } from './things'
import '../styles/poe2-ready-to-play.css'

/** Where something off gets in the way: what it is in one line, and the button that turns it on there. */
export function TurnOnHere({ id }: { id: ThingId }): React.JSX.Element {
  const { t } = useText()
  const [failed, setFailed] = useState(false)
  const { name, gain, turn } = THINGS[id]
  return (
    <div className="turn-on-here">
      <p>
        <b>{t(name)}</b>
        {t(gain)}
        {failed ? <span role="alert"> {t('readyFailed')}</span> : null}
      </p>
      <button
        type="button"
        className="action"
        aria-label={t('readyTurnOnOf', { name: t(name) })}
        onClick={() => void turn(true).then((done) => setFailed(!done))}
      >
        {t('liveTurnOn')}
      </button>
    </div>
  )
}
