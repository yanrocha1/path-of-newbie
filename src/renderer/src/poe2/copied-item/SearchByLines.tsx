import { useEffect, useId, useState } from 'react'
import { createPortal } from 'react-dom'
import type { CopiedItemCard } from '../../../../shared/poe2/copied-item'
import { SLACKS, type AdjustChoice, type Slack } from '../../../../shared/poe2/trade'
import type { Poe2Texts, TextKey } from '../i18n/texts'
import { Button, IconButton } from '../system/Button'
import { Choice } from '../system/Choice'
import { Field } from '../system/Field'
import { Moment } from '../system/Rows'
import { AdsForSale } from './AdsForSale'
import { aboutLine, nameOfLine } from './adjust-words'
import { whyNoneAtValue } from './ads-beside-value'
import {
  choiceOf,
  nowOf,
  sayNow,
  sayWrong,
  slacksOf,
  withSlack,
  wrongIn,
  type Row
} from './by-lines'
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

const SLACK_NAMES: Record<Slack, TextKey> = {
  0: 'adjustSlackNone',
  10: 'adjustSlackTen',
  20: 'adjustSlackTwenty'
}
/** The person wrote numbers of their own. */
const OWN_NUMBERS = -1

function LineToAdjust(props: {
  row: Row
  texts: Poe2Texts
  /** Its most and what is said of it only once the person opens it. */
  compact: boolean
  onChange: (change: Partial<Row>) => void
}): React.JSX.Element {
  const { row, texts, compact, onChange } = props
  const { line, isOn, least, most } = row
  const [isOpen, setOpen] = useState(most !== '')
  const isWhole = !compact || isOpen
  const id = useId()
  const name = nameOfLine(line, texts)
  // The base may give the same words as a line of the item's own.
  const short = line.cannot ? 'adjustCannot' : line.isImplicit ? 'adjustOfBase' : null
  const about =
    isWhole && !(compact && line.cannot) ? aboutLine(line, texts) : short && texts.t(short)
  const mostField =
    line.value !== null && isWhole ? (
      <Field
        label={texts.t(compact ? 'adjustMost' : 'adjustMax', { name })}
        labelHidden={!compact}
        inputMode="decimal"
        autoComplete="off"
        value={most}
        disabled={!isOn}
        onChange={(event) => onChange({ most: event.target.value })}
      />
    ) : null
  return (
    <li
      data-cannot={line.cannot}
      data-open={(compact && isOpen) || undefined}
      data-wrong={wrongIn(row, texts) ? true : undefined}
    >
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
          {about ? <small id={id}>{about}</small> : null}
        </span>
      </label>
      {line.value === null ? null : (
        <>
          <Field
            label={texts.t('adjustMin', { name })}
            labelHidden
            inputMode="decimal"
            autoComplete="off"
            value={least}
            disabled={!isOn}
            onChange={(event) => onChange({ least: event.target.value })}
          />
          {compact ? (
            <IconButton
              symbol="more"
              aria-expanded={isOpen}
              name={texts.t('adjustOpenLine', { name })}
              tip="left"
              // What is asked for is never out of sight.
              aria-disabled={(isOpen && most !== '') || undefined}
              onClick={() => setOpen(!isOpen || most !== '')}
            />
          ) : null}
          {mostField}
        </>
      )}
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
  /** For a narrow place: of each line, its most only once it is opened. */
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
  const left = useLeft(now && 'until' in now ? (now.until ?? null) : null)
  const [picked, setPicked] = useState<Slack | null>(null)
  const slacks = slacksOf(rows, texts)
  const slack = slacks.find((one) => one === picked) ?? slacks[0] ?? OWN_NUMBERS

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
          onClick={() => !isShut && onSearch(choiceOf(rows, texts))}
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
          <h4>{t(compact ? 'adjustSlackShort' : 'adjustWhat')}</h4>
          <Choice
            label={t('adjustSlack')}
            even
            value={slack as number}
            onChange={(next) => {
              const one = SLACKS.find((known) => known === next)
              if (one !== undefined) {
                setPicked(one)
                onRows(withSlack(rows, one, texts))
              }
            }}
            options={SLACKS.map((one) => ({
              value: one as number,
              name: !compact
                ? t(SLACK_NAMES[one])
                : one === 0
                  ? t('adjustSlackNo')
                  : `${texts.n(one)}%`
            }))}
          />
          {compact ? null : (
            <p aria-hidden="true" className="search-by-lines-heads">
              <span>{t('adjustLeast')}</span>
              <span>{t('adjustMost')}</span>
            </p>
          )}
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
