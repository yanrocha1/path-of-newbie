import { useEffect, useId, useState } from 'react'
import { createPortal } from 'react-dom'
import type { CopiedItemCard } from '../../../../shared/poe2/copied-item'
import { SLACKS, type AdjustChoice } from '../../../../shared/poe2/trade'
import type { Poe2Texts } from '../i18n/texts'
import { Button } from '../system/Button'
import { Choice } from '../system/Choice'
import { Field } from '../system/Field'
import { NameTip } from '../system/NameTip'
import { Moment } from '../system/Rows'
import { AdsForSale } from './AdsForSale'
import { aboutLine } from './adjust-words'
import { whyNoneAtValue } from './ads-beside-value'
import {
  choiceOf,
  nowOf,
  sayNow,
  sayWrong,
  slackOf,
  withSlack,
  wrongIn,
  type Row
} from './by-lines'
import { lineBesideNumber } from './line-without-number'
import { sayWorth, valueToShow } from '../prices/price-words'

/** Ticks each second, only until then. */
function useLeft(until: number | null): number {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    if (until === null) {
      return
    }
    const tick = (): void => {
      setNow(Date.now())
      if (Date.now() >= until) {
        clearInterval(timer)
      }
    }
    const timer = setInterval(tick, 1000)
    tick()
    return () => clearInterval(timer)
  }, [until])
  return until === null ? 0 : Math.max(0, until - now)
}

function LineToAdjust(props: {
  row: Row
  texts: Poe2Texts
  /** In a narrow place, why it cannot be searched is said in fewer words. */
  compact: boolean
  onChange: (change: Partial<Row>) => void
}): React.JSX.Element {
  const { row, texts, compact, onChange } = props
  const { t } = texts
  const { line, isOn } = row
  const id = useId()
  const { name, own } = lineBesideNumber(line, texts)
  // The base may give the same words as a line of the item's own.
  const short = line.cannot ? 'adjustCannot' : line.isImplicit ? 'adjustOfBase' : null
  const about = compact ? short && t(short) : aboutLine(line, texts)
  return (
    <li data-cannot={line.cannot} data-wrong={wrongIn(row, texts) ? true : undefined}>
      <label>
        <input
          type="checkbox"
          checked={isOn}
          disabled={line.cannot}
          aria-describedby={about ? id : undefined}
          onChange={(event) => onChange({ isOn: event.target.checked })}
        />
        <span>
          {name}
          {own ? (
            <span className="search-by-lines-own">
              {' '}
              <span className={compact ? 'po-said' : undefined}>{t('adjustOwn')} </span>
              {own}
            </span>
          ) : null}
          {about ? <small id={id}>{about}</small> : null}
        </span>
      </label>
      {line.value === null
        ? null
        : (['least', 'most'] as const).map((end) => (
            <Field
              key={end}
              label={t(end === 'least' ? 'adjustMin' : 'adjustMax', { name })}
              labelHidden
              inputMode="decimal"
              autoComplete="off"
              placeholder="–"
              value={row[end]}
              disabled={!isOn}
              onChange={(event) => onChange({ [end]: event.target.value, isOwn: true })}
            />
          ))}
    </li>
  )
}

/** Not while it is on its way. */
const isListLost = ({ forSale, worth, asksWorth }: CopiedItemCard): boolean =>
  forSale === null || (!worth && !asksWorth)

/** The lines of the item, for the person to say which count and how much of each, and what the search found.
 *  The same in the app and over the game. Only the press on the button searches. */
export function SearchByLines(props: {
  card: CopiedItemCard
  texts: Poe2Texts
  rows: readonly Row[]
  onRows: (rows: readonly Row[]) => void
  onSearch: (choice: readonly AdjustChoice[]) => void
  onOpenSite: () => void
  /** Why the site is not asked at all. */
  unsought?: string | null
  /** Where the button goes; under the lines without it. Null until that place is there. */
  footIn?: Element | null
  /** For a narrow place. */
  compact?: boolean
}): React.JSX.Element {
  const {
    card,
    texts,
    rows,
    onRows,
    onSearch,
    onOpenSite,
    unsought,
    footIn,
    compact = false
  } = props
  const { t } = texts
  const isOver = footIn === undefined
  const mine = card.adjusted?.found
  const now = card.adjusted?.now ?? (isOver && !mine ? nowOf(card) : undefined)
  const found = mine ?? (isOver ? card.forSale : null)
  // The search of the person is of what they chose, and never of the value above.
  const why = !mine && found ? whyNoneAtValue(card, found) : null
  const [pressed, setPressed] = useState<string | null>(null)
  const choice = JSON.stringify(choiceOf(rows, texts))
  // What failed shuts only the very search that failed, and never one with other lines.
  const isOther = now?.is === 'failed' && (!card.adjusted?.now || choice !== pressed)
  const leftOf = useLeft(now && 'until' in now ? (now.until ?? null) : null)
  const left = isOther ? 0 : leftOf
  const wrong = sayWrong(rows, texts)
  const isBusy = now?.is === 'looking' || now?.is === 'queued'
  /** The app would ask nothing before then. */
  const isHeld = now !== undefined && now.is !== 'queued' && left > 0
  const isShut = isBusy || isHeld || wrong !== null || Boolean(unsought)
  const told = sayNow(now, left, texts)
  // In the app the value is at the top of the card, out of sight from here.
  const done = !isOver && mine?.worth.is === 'range'
  const said =
    unsought ??
    (isBusy || isHeld
      ? told
      : (wrong ??
        told ??
        (done ? t('adjustDone', { value: sayWorth(mine.worth, texts).value }) : null)))
  // Over the game its place is where the list goes, while there is none.
  const beside =
    isOver && !found ? (unsought ?? told ?? (isListLost(card) ? t('adsPress') : null)) : null

  const foot = (
    <div className="copied-adjust-foot">
      <div className="copied-adjust-acts">
        {/* Above the button, or it could be out of sight in a low window. */}
        <p role="status">{said === beside ? null : said}</p>
        <Button
          kind="main"
          waiting={isBusy}
          aria-disabled={isShut || undefined}
          onClick={() => {
            if (!isShut) {
              setPressed(choice)
              onSearch(choiceOf(rows, texts))
            }
          }}
        >
          {t('adjustSearch')}
        </Button>
      </div>
    </div>
  )
  return (
    <div className="search-by-lines">
      <section aria-label={t('adjustWhat')}>
        <header>
          <h4 className={compact ? 'po-said' : undefined}>{t('adjustWhat')}</h4>
          <Choice
            label={t('adjustSlack')}
            even
            value={slackOf(rows) as number}
            onChange={(next) => {
              const one = SLACKS.find((known) => known === next)
              if (one !== undefined) {
                onRows(withSlack(rows, one, texts))
              }
            }}
            options={SLACKS.map((one) => ({
              value: one as number,
              name: one === 0 ? t('adjustSlackNo') : `±${texts.n(one)}%`
            }))}
          />
          <p className="search-by-lines-heads">
            <span aria-hidden="true">{t(compact ? 'adjustLeastShort' : 'adjustLeast')}</span>
            <NameTip name={t('adjustMostTip')} side="bottom">
              <button type="button" aria-label={`${t('adjustMost')}. ${t('adjustMostTip')}`}>
                {t(compact ? 'adjustMostShort' : 'adjustMost')}
              </button>
            </NameTip>
          </p>
        </header>
        <ul>
          {rows.map((row) => (
            <LineToAdjust
              key={row.line.key}
              row={row}
              texts={texts}
              compact={compact}
              onChange={(change) =>
                onRows(rows.map((one) => (one === row ? { ...one, ...change } : one)))
              }
            />
          ))}
          {/\(rune\)/.test(card.text) ? (
            <li className="search-by-lines-note">{t('adjustRunes')}</li>
          ) : null}
        </ul>
        {isOver ? foot : footIn && createPortal(foot, footIn)}
      </section>
      {found ? (
        <AdsForSale
          found={found}
          isValueOfFile={valueToShow(card).price?.is === 'price'}
          whyNone={why}
          lines={rows.map(({ line }) => line)}
          texts={texts}
          isPast={isBusy}
          compact={compact}
          onOpenSite={onOpenSite}
        />
      ) : beside ? (
        <Moment
          kind={
            isBusy
              ? 'waiting'
              : isHeld || (now?.is === 'failed' && now.until === undefined)
                ? 'failed'
                : 'empty'
          }
          title={beside}
        />
      ) : null}
    </div>
  )
}
