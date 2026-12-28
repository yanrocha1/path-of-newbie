import { useText } from '../i18n/use-text'
import { Icon } from '../shell/Icon'
import { Button } from '../system/Button'
import { findInGuide, hasGuide } from './bring-guide'
import { finishParts, outOfTray } from './bring-parts'
import { useBring } from './bring-state'
import { partRanges } from './parts-ranges'
import '../styles/poe2-parts.css'

/** The phases that arrived so far, in the order they will be played, and the way to say that was all. */
export function PartsTray(): React.JSX.Element | null {
  const { t } = useText()
  const { tray, page } = useBring()
  if (tray.length === 0) {
    return null
  }
  const n = tray.length
  const ranges = partRanges(tray)
  const isMissing = ranges.some(({ part }) => part === null)
  const canFind = hasGuide(page, tray)
  return (
    <section className="parts" aria-label={t('partsTray')}>
      <header>
        <h2 role="status">{t(n === 1 ? 'partsArrivedOne' : 'partsArrived', { n })}</h2>
        {n > 1 ? <span>{t('partsInOrder')}</span> : null}
      </header>
      {n > 1 && ranges.every(({ isSure }) => isSure) ? (
        <div className="parts-ruler" aria-hidden="true">
          {ranges.map(({ part, from, to }) => (
            <i
              key={part?.id ?? from}
              data-missing={part ? undefined : ''}
              style={{ flexGrow: to - from + 1 }}
            />
          ))}
        </div>
      ) : null}
      <ol>
        {ranges.map(({ part, from, to, isSure }) => (
          <li key={part?.id ?? from} className="part" data-missing={part ? undefined : ''}>
            <b>
              {isSure
                ? to > from
                  ? t('partsFromTo', { from, to })
                  : from
                : t(part?.points === 1 ? 'bringPoint' : 'bringPoints', { n: part?.points ?? 0 })}
            </b>
            <span>{part ? part.name : t('partsLack')}</span>
            {part ? (
              <>
                {part.file && part.file !== part.name ? <small>{part.file}</small> : null}
                <button
                  type="button"
                  className="part-out"
                  aria-label={t('partsOut', { name: part.name })}
                  title={t('partsOut', { name: part.name })}
                  onClick={() => outOfTray(part.id)}
                >
                  <Icon name="accept" inherit size={20} />
                  <Icon name="close" inherit size={18} />
                </button>
              </>
            ) : canFind ? (
              <Button kind="main" onClick={findInGuide}>
                {t('partsFind')}
              </Button>
            ) : null}
          </li>
        ))}
      </ol>
      <div className="parts-end">
        <Button kind={isMissing && canFind ? 'plain' : 'main'} onClick={() => void finishParts()}>
          {t(n === 1 ? 'partsUseOne' : 'partsUse', { n })}
        </Button>
        <p>{t(isMissing ? 'partsMissing' : 'partsMore')}</p>
      </div>
    </section>
  )
}
