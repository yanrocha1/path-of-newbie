import { useEffect, useRef, useState } from 'react'
import type { AdjustLine } from '../../../../shared/poe2/trade'
import type { GlanceAct, GlanceView } from '../../../../shared/poe2/windows/glance'
import type { WholeView as Whole } from '../../../../shared/poe2/windows/whole'
import { rowsOf } from '../copied-item/by-lines'
import { Drawing, isLongName } from '../copied-item/CopiedItem'
import { sayGesture } from '../copied-item/kept-words'
import { SearchByLines } from '../copied-item/SearchByLines'
import { textsIn, type Poe2Texts } from '../i18n/texts'
import { IconButton } from '../system/Button'
import { Engraving } from '../system/Engraving'
import { OnItsOwn } from './OnItsOwn'
import { useAppAlive } from './use-app-alive'

const act = (what: GlanceAct): void =>
  void globalThis.poe2Glance
    .act(what)
    .catch((error: unknown) => console.error('[poe2] the press did nothing', error))
const hide = (): void => act({ name: 'hide' })

const UNSOUGHT = { off: 'wholeOff', untold: 'wholeUntold' } as const

function Lines(props: {
  of: Whole & { readonly card: NonNullable<Whole['card']> }
  lines: readonly AdjustLine[]
  texts: Poe2Texts
}): React.JSX.Element {
  const { of, lines, texts } = props
  const { card, unsought } = of
  // What the person marks stays, whatever comes after of the item.
  const [rows, setRows] = useState(() => rowsOf(lines, texts))
  return (
    <SearchByLines
      card={card}
      texts={texts}
      rows={rows}
      onRows={setRows}
      unsought={unsought && texts.t(UNSOUGHT[unsought])}
      onSearch={(choice) => act({ name: 'whole-search', id: card.id, choice })}
      onOpenSite={() => act({ name: 'item-search', id: card.id })}
    />
  )
}

function Inside({ of, texts }: { of: Whole; texts: Poe2Texts }): React.JSX.Element {
  const { t } = texts
  const { card, lines } = of
  if (!card) {
    return <p className="whole-say">{t('wholeCopy')}</p>
  }
  if (card.worth?.is === 'bound') {
    return <p className="whole-say">{t('wholeBound')}</p>
  }
  return typeof lines === 'string' ? (
    <p className="whole-say" role="status">
      {t(lines === 'none' ? 'wholeNoLines' : 'adjustReading')}
    </p>
  ) : (
    <Lines key={card.id} of={{ ...of, card }} lines={lines} texts={texts} />
  )
}

/** The search with all the lines of the item, over the game. A press beside it closes it: the game is
 *  behind, and never gets that press. */
export function WholeView({ whole, language }: GlanceView): React.JSX.Element | null {
  const texts = textsIn(language)
  const { t } = texts
  const isAlive = useAppAlive()
  /** Pressed there, and not dragged from the letters of a field. */
  const isBeside = useRef(false)
  useEffect(() => {
    const press = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        hide()
      }
    }
    addEventListener('keydown', press)
    return () => removeEventListener('keydown', press)
  }, [])
  if (!whole || !isAlive) {
    return null
  }
  const { at, card } = whole
  const { name, base } = card ? (card.head.said ?? card.head) : { name: null, base: null }
  const gesture = card?.kept ? sayGesture(card, texts) : null
  return (
    <div
      className="poe2 whole-view"
      lang={language === 'en' ? 'en' : 'pt-BR'}
      onPointerDown={(event) => {
        isBeside.current = event.target === event.currentTarget
      }}
      // Once it is up again: the game would get the rest of the press.
      onPointerUp={(event) => {
        if (isBeside.current && event.target === event.currentTarget) {
          hide()
        }
      }}
    >
      <OnItsOwn>
        <section
          className="copied-item whole-item"
          aria-label={t('wholeTitle')}
          style={{ left: at.x, top: at.y, width: at.width, height: at.height }}
        >
          <Engraving />
          <header>
            {card ? <Drawing head={card.head} about={card.about} /> : null}
            <span
              className="copied-name"
              data-rarity={card?.head.rarity}
              data-long={isLongName(name) || undefined}
            >
              <b>{card ? (name ?? t('copiedUnnamed')) : t('wholeTitle')}</b>
              {base ? <small>{base}</small> : null}
              {gesture ? <small>{gesture.text}</small> : null}
            </span>
            <IconButton
              symbol="close"
              name={t('wholeCloses', { keys: whole.shortcut })}
              tip="left"
              onClick={hide}
            />
          </header>
          <Inside of={whole} texts={texts} />
        </section>
      </OnItsOwn>
    </div>
  )
}
