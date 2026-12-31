import { useCallback, useId, useLayoutEffect, useState } from 'react'
import type { CopiedItemCard } from '../../../../shared/poe2/copied-item'
import { isAdjustable, type AdjustChoice, type AdjustLine } from '../../../../shared/poe2/trade'
import type { Poe2Texts } from '../i18n/texts'
import { Button } from '../system/Button'
import { rowsOf, type Row } from './by-lines'
import { SearchByLines } from './SearchByLines'

const NOT_YET: ReadonlySet<string> = new Set(['looking', 'queued', 'identify', 'bound', 'exchange'])
/** Only once the app has said its own, of what has lines to choose from. In the whole search it says none. */
export const mayAdjust = ({ text, worth, whole }: CopiedItemCard): boolean =>
  (whole ? !worth : worth !== undefined && !NOT_YET.has(worth.is)) && isAdjustable(text)

type Shown = { readonly isOpen: boolean; readonly rows: readonly Row[] | 'reading' | 'none' }
const SHUT: Shown = { isOpen: false, rows: 'reading' }
/** What is on screen now. Another width of the window draws the card anew, elsewhere: that one begins from
 *  here, and a card that closes leaves nothing. */
let onScreen: (Shown & { readonly id: string }) | null = null

/** The lines of the item, for the person to say which ones count. Only a press searches, and only in the
 *  app's own card. */
export function AdjustSearch(props: {
  card: CopiedItemCard
  texts: Poe2Texts
  /** Null when the app knows no lines of it. */
  linesOf: () => Promise<readonly AdjustLine[] | null>
  onSearch: (choice: readonly AdjustChoice[]) => void
  onOpenSite: () => void
  onBack: () => Promise<void>
}): React.JSX.Element | null {
  const { card, texts, linesOf, onSearch, onOpenSite, onBack } = props
  const { t } = texts
  // Without a value of the app there is nothing to go back to.
  const isAdjusted = card.adjusted?.found !== undefined && card.worth !== undefined
  const [begun] = useState(() => (onScreen?.id === card.id ? onScreen : SHUT))
  const [isOpen, setOpen] = useState(begun.isOpen)
  const [rows, setRows] = useState(begun.rows)
  useLayoutEffect(() => {
    onScreen = { id: card.id, isOpen, rows }
    return () => {
      onScreen = null
    }
  }, [card.id, isOpen, rows])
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
    setRows(lines ? rowsOf(lines, texts) : 'none')
  }
  function toggle(): void {
    setOpen(!isOpen)
    // What was chosen stays there while the card does.
    if (!isOpen && !Array.isArray(rows)) {
      void read()
    }
  }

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
        {isAdjusted ? (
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
            <SearchByLines
              card={card}
              texts={texts}
              rows={rows}
              onRows={setRows}
              onSearch={onSearch}
              onOpenSite={onOpenSite}
              // At the foot of the card, always whole, while the lines scroll.
              footIn={inCard}
            />
          ) : (
            <p role="status">{t(rows === 'none' ? 'adjustNoLines' : 'adjustReading')}</p>
          )}
        </div>
      ) : null}
    </section>
  )
}
