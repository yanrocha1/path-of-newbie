import { useState } from 'react'
import {
  guideKey,
  layOut,
  pickAll,
  pickOfGuide,
  pickOnly,
  type LaidPart,
  type Poe2BroughtBuild,
  type WhyUsed
} from '../../../../shared/poe2/build'
import { useText, type TextKey } from '../i18n/use-text'
import { Icon } from '../shell/Icon'
import { Button } from '../system/Button'
import { findInGuide, hasGuide } from './bring-guide'
import { finishParts, outOfTray, pickPart, sayLevel, sayOneGuide } from './bring-parts'
import { useBring } from './bring-state'
import { LevelInput } from './LevelInput'
import { Groups } from './PartsQuestions'
import { partRanges } from './parts-ranges'

type TrayPart = LaidPart<Poe2BroughtBuild>

const WHY: Record<WhyUsed, TextKey> = {
  person: 'partsWhyPerson',
  newest: 'partsWhyNewest',
  'same-date': 'partsWhySameDate',
  points: 'partsWhyPoints',
  cheap: 'partsWhyCheap',
  name: 'partsWhyName'
}

function Part(props: { part: TrayPart; to: number; isFixing: boolean }): React.JSX.Element {
  const { part, to, isFixing } = props
  const { id, name, file, level, className, ascendancy, isSure, beside, why, isOdd, used } = part
  const { shared, points } = part
  const { t, moment } = useText()
  const date = moment(part.made ?? part.at)
  const who = [className, ascendancy].filter(Boolean).join(' \u00b7 ')
  const note = !used
    ? beside === 'version'
      ? t('partsVersion', { date })
      : t(
          beside === 'again'
            ? 'partsAgain'
            : beside === 'same-name'
              ? 'partsSameNameLeft'
              : 'partsUnused'
        )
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
        {who || shared ? (
          <small className="part-who">
            {[shared && t('bringPoints', { n: points }), who].filter(Boolean).join(' \u00b7 ')}
          </small>
        ) : null}
        {note ? <small>{note}</small> : null}
        {why.map((one) => (
          <small key={one} className="part-why">
            {t(WHY[one], { date })}
          </small>
        ))}
      </span>
      {used && shared ? (
        <Button
          kind="word"
          onClick={() => pickPart(why.includes('person') ? pickAll(shared) : pickOnly(id))}
        >
          {t(why.includes('person') ? 'partsUseAll' : 'partsUseOnly')}
        </Button>
      ) : used ? (
        file && file !== name ? (
          <small title={file}>{file}</small>
        ) : null
      ) : (
        <Button
          kind="word"
          onClick={() => pickPart(shared && beside !== 'version' ? pickOnly(id) : id)}
        >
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
  const { parts, guides, isByName } = layOut(tray, { said, picked })
  if (guides.length > 1) {
    return (
      <section className="parts" aria-label={t('partsTray')}>
        <h2 role="status">
          {t(isByName ? 'partsPerhapsGuides' : 'partsManyGuides', { n: guides.length })}
        </h2>
        <p>{t(isByName ? 'partsWhichName' : 'partsWhichGuide')}</p>
        <Groups
          groups={guides}
          onPick={([first]) => pickPart(pickOfGuide(guideKey(first!)))}
          {...(isByName && { onOneGuide: sayOneGuide })}
        />
      </section>
    )
  }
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
      {inUse.some(({ shared, why }) => shared && !why.includes('person')) ? (
        <p role="status">{t('partsSameName')}</p>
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
