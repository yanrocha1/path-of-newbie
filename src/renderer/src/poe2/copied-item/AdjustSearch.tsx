import { useCallback, useEffect, useId, useLayoutEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import type { CopiedAdjusting, CopiedItemCard } from '../../../../shared/poe2/copied-item'
import { isAdjustable, type AdjustChoice, type AdjustLine } from '../../../../shared/poe2/trade'
import type { Poe2Texts } from '../i18n/texts'
import { sayWorth } from '../prices/price-words'
import { Button } from '../system/Button'
import { Field } from '../system/Field'
import {
  aboutLine,
  isTooBig,
  MOST,
  nameOfLine,
  readNumber,
  sayLeft,
  writeNumber
} from './adjust-words'

const NOT_YET: ReadonlySet<string> = new Set(['looking', 'queued', 'identify', 'bound', 'exchange'])
/** Only once the app has said its own, of what has lines to choose from. */
export const mayAdjust = ({ text, worth }: CopiedItemCard): boolean =>
  worth !== undefined && !NOT_YET.has(worth.is) && isAdjustable(text)

type Row = { readonly line: AdjustLine; readonly isOn: boolean; readonly least: string }

type Shown = { readonly isOpen: boolean; readonly rows: readonly Row[] | 'reading' | 'none' }
const SHUT: Shown = { isOpen: false, rows: 'reading' }
/** What is on screen now. Another width of the window draws the card anew, elsewhere: that one begins from
 *  here, and a card that closes leaves nothing. */
let onScreen: (Shown & { readonly id: string }) | null = null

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

function sayNow(now: CopiedAdjusting | undefined, left: number, texts: Poe2Texts): string | null {
  const { t } = texts
  switch (now?.is) {
    case undefined:
      return null
    case 'looking':
      return t('adjustLooking')
    case 'failed':
      return t('adjustFailed')
    case 'league':
      return t('worthLeague')
    case 'queued':
      return left > 0 ? t('adjustQueued', { left: sayLeft(left, texts) }) : t('adjustLooking')
    case 'wait':
    case 'stopped':
      return left > 0
        ? t(now.is === 'wait' ? 'adjustWait' : 'adjustStopped', { left: sayLeft(left, texts) })
        : t('adjustFree')
  }
}

function LineToAdjust(props: {
  row: Row
  texts: Poe2Texts
  onChange: (change: Partial<Row>) => void
}): React.JSX.Element {
  const { row, texts, onChange } = props
  const { line, isOn, least } = row
  const id = useId()
  const name = nameOfLine(line, texts)
  const about = aboutLine(line, texts)
  return (
    <li
      data-cannot={line.cannot}
      data-wrong={isOn && line.min !== null && readNumber(least, texts) === null ? true : undefined}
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
      {line.min === null ? null : (
        <Field
          label={texts.t('adjustMin', { name })}
          labelHidden
          inputMode="decimal"
          autoComplete="off"
          value={least}
          disabled={!isOn}
          onChange={(event) => onChange({ least: event.target.value })}
        />
      )}
    </li>
  )
}

/** The lines of the item, for the person to say which ones count. Only a press searches, and only in the
 *  app's own card. */
export function AdjustSearch(props: {
  card: CopiedItemCard
  texts: Poe2Texts
  /** Null when the app knows no lines of it. */
  linesOf: () => Promise<readonly AdjustLine[] | null>
  onSearch: (choice: readonly AdjustChoice[]) => void
  onBack: () => Promise<void>
}): React.JSX.Element | null {
  const { card, texts, linesOf, onSearch, onBack } = props
  const { t } = texts
  const { now, found } = card.adjusted ?? {}
  const [begun] = useState(() => (onScreen?.id === card.id ? onScreen : SHUT))
  const [isOpen, setOpen] = useState(begun.isOpen)
  const [rows, setRows] = useState(begun.rows)
  useLayoutEffect(() => {
    onScreen = { id: card.id, isOpen, rows }
    return () => {
      onScreen = null
    }
  }, [card.id, isOpen, rows])
  const left = useLeft(now && 'until' in now ? now.until : null)
  const panel = useId()
  const [inCard, setInCard] = useState<Element | null>(null)
  const findCard = useCallback(
    (own: HTMLElement | null) => setInCard(own?.closest('.copied-item') ?? null),
    []
  )

  async function read(): Promise<void> {
    setRows('reading')
    const lines = await linesOf().catch((error: unknown) => {
      console.error('[poe2] the lines of the item did not open', error)
      return null
    })
    setRows(
      lines?.map((line) => ({
        line,
        isOn: line.counted,
        least: line.min === null ? '' : writeNumber(line.min, texts)
      })) ?? 'none'
    )
  }
  function toggle(): void {
    setOpen(!isOpen)
    // What was chosen stays there while the card does.
    if (!isOpen && !Array.isArray(rows)) {
      void read()
    }
  }

  const chosen = Array.isArray(rows) ? rows.filter(({ isOn }) => isOn) : []
  const choice = chosen.map(({ line: { key, min }, least }) => ({
    key,
    min: min === null ? null : readNumber(least, texts),
    isWhole: min === null || readNumber(least, texts) !== null
  }))
  const wrong =
    chosen.length === 0
      ? t('adjustPickOne')
      : choice.some(({ isWhole }) => !isWhole)
        ? t(
            chosen.some(({ line, least }) => line.min !== null && isTooBig(least, texts))
              ? 'adjustTooBig'
              : 'adjustNumber',
            { most: texts.n(MOST) }
          )
        : null
  const isBusy = now?.is === 'looking' || now?.is === 'queued'
  const isHeld = (now?.is === 'wait' || now?.is === 'stopped') && left > 0
  const told = sayNow(now, left, texts)
  // The value is at the top of the card, out of sight from here.
  const done = found && t('adjustDone', { value: sayWorth(found.worth, texts).value })
  const said = isBusy || isHeld ? told : (wrong ?? told ?? done)

  if (!mayAdjust(card)) {
    return null
  }
  return (
    <section ref={findCard} className="copied-adjust" aria-label={t('adjust')}>
      <div className="copied-adjust-acts">
        <Button
          symbol="find"
          aria-expanded={isOpen}
          aria-controls={isOpen ? panel : undefined}
          title={t('adjustText')}
          onClick={toggle}
        >
          {t(isOpen ? 'adjustClose' : 'adjust')}
        </Button>
        {found ? (
          <Button
            kind="word"
            onClick={() => void onBack().then(() => (isOpen ? read() : setRows('reading')))}
          >
            {t('adjustBack')}
          </Button>
        ) : null}
      </div>
      {isOpen ? (
        <div id={panel}>
          {Array.isArray(rows) ? (
            <>
              <h4>{t('adjustWhat')}</h4>
              <p>{t('adjustHow')}</p>
              <ul>
                {rows.map((row) => (
                  <LineToAdjust
                    key={row.line.key}
                    row={row}
                    texts={texts}
                    onChange={(change) =>
                      setRows(rows.map((one) => (one === row ? { ...one, ...change } : one)))
                    }
                  />
                ))}
              </ul>
              {/* At the foot of the card, always whole, while the lines scroll. */}
              {inCard &&
                createPortal(
                  <div className="copied-adjust-foot">
                    {' '}
                    <div className="copied-adjust-acts">
                      {/* Above the button, or it could be out of sight in a low window. */}
                      <p role="status">{said}</p>
                      <Button
                        waiting={isBusy}
                        aria-disabled={isBusy || isHeld || wrong !== null || undefined}
                        onClick={() =>
                          !isBusy &&
                          !isHeld &&
                          wrong === null &&
                          onSearch(choice.map(({ key, min }) => ({ key, min })))
                        }
                      >
                        {t('adjustSearch')}
                      </Button>
                    </div>
                  </div>,
                  inCard
                )}
            </>
          ) : (
            <p role="status">{t(rows === 'none' ? 'adjustNoLines' : 'adjustReading')}</p>
          )}
        </div>
      ) : null}
    </section>
  )
}
