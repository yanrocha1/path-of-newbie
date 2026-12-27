import { useText } from '../i18n/use-text'
import { Icon } from '../shell/Icon'
import {
  closeUnrecognised,
  sayUnrecognised,
  useToldUnknown,
  useUnrecognised,
  type Unknown
} from './unrecognised-parts'

const useIsTold = (unknown: readonly Unknown[]): boolean => {
  const closed = useToldUnknown((state) => state.closed)
  return unknown.every(({ key }) => closed.includes(key))
}

/** Said once: what the person closed never comes back, not even in another opening of the app. */
export function UnrecognisedNotice(): React.JSX.Element | null {
  const { t } = useText()
  const unknown = useUnrecognised()
  if (useIsTold(unknown)) {
    return null
  }
  return (
    <div className="panel-notice">
      <section className="status-notice" aria-label={t('unknownTitle')}>
        <Icon name="alert" size={32} />
        <div>
          <h2>{t('unknownTitle')}</h2>
          {sayUnrecognised(unknown, t)}
        </div>
        <button type="button" className="secondary" onClick={() => closeUnrecognised(unknown)}>
          {t('unknownClose')}
        </button>
      </section>
    </div>
  )
}

/** Beside the numbers for as long as it is true, once the notice that says the same was closed. */
export function UnrecognisedLine(): React.JSX.Element | null {
  const { t } = useText()
  const unknown = useUnrecognised()
  const isTold = useIsTold(unknown)
  return isTold && unknown.length > 0 ? (
    <p className="numbers-leave-out">
      <Icon name="alert" size={16} />
      <span>{sayUnrecognised(unknown, t)}</span>
    </p>
  ) : null
}
