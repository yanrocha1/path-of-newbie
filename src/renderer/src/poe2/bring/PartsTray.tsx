import { orderParts } from '../../../../shared/poe2/build'
import { useText } from '../i18n/use-text'
import { Icon } from '../shell/Icon'
import { finishParts, outOfTray } from './bring-parts'
import { useBring } from './bring-state'
import '../styles/poe2-parts.css'

/** The phases that arrived so far, in the order they will be played, and the way to say that was all. */
export function PartsTray(): React.JSX.Element | null {
  const { t } = useText()
  const tray = useBring((state) => state.tray)
  if (tray.length === 0) {
    return null
  }
  const n = tray.length
  return (
    <section className="parts" aria-label={t('partsTray')}>
      <h3 role="status">{t(n === 1 ? 'partsArrivedOne' : 'partsArrived', { n })}</h3>
      <ol>
        {orderParts(tray).map(({ id, name, level, isSure, points }) => (
          <li key={id} className="part">
            <Icon name="accept" size={20} />
            <span>
              <b>{name}</b>
              <small>
                {isSure
                  ? t('partsFromLevel', { n: level })
                  : t(points === 1 ? 'bringPoint' : 'bringPoints', { n: points })}
              </small>
            </span>
            <button
              type="button"
              className="part-out"
              aria-label={t('partsOut', { name })}
              title={t('partsOut', { name })}
              onClick={() => outOfTray(id)}
            >
              <Icon name="close" size={16} />
            </button>
          </li>
        ))}
      </ol>
      <div className="parts-end">
        <button type="button" className="primary" onClick={() => void finishParts()}>
          {t('partsDone')}
        </button>
        <p>{t('partsMissing')}</p>
      </div>
    </section>
  )
}
