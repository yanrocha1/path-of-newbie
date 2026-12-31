import { useState } from 'react'
import { useText } from '../i18n/use-text'
import { Icon } from '../shell/Icon'
import { Button } from '../system/Button'
import { findInGuide, hasGuide } from './bring-guide'
import { finishParts, outOfTray, pickPart, sayLevel } from './bring-parts'
import { useBring } from './bring-state'
import { LevelInput } from './LevelInput'
import { layOut, type LaidPart } from './parts-layout'
import { partRanges } from './parts-ranges'

function Part(props: { part: LaidPart; to: number; isFixing: boolean }): React.JSX.Element {
  const { part, to, isFixing } = props
  const { id, name, file, level, className, ascendancy, isSure, isAgain, isOdd, used } = part
  const { t } = useText()
  const who = [className, ascendancy].filter(Boolean).join(' \u00b7 ')
  const note = !used
    ? t(isAgain ? 'partsAgain' : 'partsUnused')
    : isOdd
      ? t('partsOdd')
      : isSure
        ? null
        : t('partsByPoints')
  return (
    <li className="part" data-unused={!used} data-unsure={used && (!isSure || isOdd)}>
      {used && (isFixing || !isSure) ? (
        <LevelInput late name={name} level={level} onLevel={(said) => sayLevel(id, said)} />
      ) : (
        <b>{used && to > level ? t('partsFromTo', { from: level, to }) : level}</b>
      )}
      <span>
        {name}
        {who ? <small className="part-who">{who}</small> : null}
        {note ? <small>{note}</small> : null}
      </span>
      {used ? (
        file && file !== name ? (
          <small title={file}>{file}</small>
        ) : null
      ) : (
        <Button kind="word" onClick={() => pickPart(id)}>
          {t('partsUseThis')}
        </Button>
      )}
      <button
        type="button"
        className="part-out"
        aria-label={t('partsOut', { name })}
        title={t('partsOut', { name })}
        onClick={() => outOfTray(id)}
      >
        {used ? <Icon name="accept" inherit size={20} /> : null}
        <Icon name="close" inherit size={18} />
      </button>
    </li>
  )
}

/** The phases that arrived, in the order they will be played, with what is missing or came twice: the
 *  person corrects it here, and says that was all. */
export function PartsTray(): React.JSX.Element | null {
  const { t } = useText()
  const { tray, page, said, picked, into } = useBring()
  const [isFixing, setFixing] = useState(false)
  if (tray.length === 0) {
    return null
  }
  const { parts } = layOut(tray, { said, picked })
  const inUse = parts.filter(({ used }) => used)
  const n = inUse.length
  const ranges = partRanges(inUse, into === null)
  const isMissing = ranges.some(({ part, isTail }) => part === null && !isTail)
  const isGuess = ranges.some(({ isSure }) => !isSure)
  const canFind = hasGuide(page, tray)
  return (
    <section className="parts" aria-label={t('partsTray')}>
      <header>
        <h2 role="status">{t(n === 1 ? 'partsArrivedOne' : 'partsArrived', { n })}</h2>
        {n > 1 ? <span>{t('partsInOrder')}</span> : null}
      </header>
      {ranges.length > 1 && !isGuess ? (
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
        {ranges.flatMap(({ part, from, to, isTail }) =>
          part
            ? [part, ...parts.filter(({ used, level }) => !used && level === part.level)].map(
                (one) => <Part key={one.id} part={one} to={to} isFixing={isFixing} />
              )
            : [
                <li key={from} className="part" data-missing="">
                  <b>{to > from ? t('partsFromTo', { from, to }) : from}</b>
                  <span>{t(isTail ? 'partsNoneAfter' : 'partsLack')}</span>
                  {canFind && !isTail ? (
                    <Button kind="main" onClick={findInGuide}>
                      {t('partsFind')}
                    </Button>
                  ) : null}
                </li>
              ]
        )}
      </ol>
      <div className="parts-end">
        <Button kind={isMissing && canFind ? 'plain' : 'main'} onClick={() => void finishParts()}>
          {t(n === 1 ? 'partsUseOne' : 'partsUse', { n })}
        </Button>
        {n > 1 ? (
          <Button kind="word" onClick={() => setFixing(!isFixing)}>
            {t(isFixing ? 'done' : 'partsFix')}
          </Button>
        ) : null}
        <p>{t(isGuess ? 'partsGuess' : isMissing ? 'partsMissing' : 'partsMore')}</p>
      </div>
    </section>
  )
}
