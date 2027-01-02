import { useEffect, useRef, useState } from 'react'
import type { AdjustLine } from '../../../../shared/poe2/trade'
import type { GlanceAct } from '../../../../shared/poe2/windows/glance'
import type { WholeView as Whole } from '../../../../shared/poe2/windows/whole'
import { rowsOf, type Row } from '../copied-item/by-lines'
import { Drawing } from '../copied-item/CopiedDrawing'
import { isLongName } from '../copied-item/CopiedItem'
import { sayCard, sayGesture, sayWayBack } from '../copied-item/kept-words'
import { SearchByLines } from '../copied-item/SearchByLines'
import type { Poe2Texts } from '../i18n/texts'
import { ValueLines } from '../prices/ValueLines'
import { IconButton } from '../system/Button'
import { Engraving } from '../system/Engraving'

type Act = (what: GlanceAct) => void
const UNSOUGHT = { off: 'wholeOff', untold: 'wholeUntold' } as const
/** Of one press of an arrow: further than what main takes for the first place. */
const STEP = 24

function Lines(props: {
  of: Whole & { readonly card: NonNullable<Whole['card']> }
  lines: readonly AdjustLine[]
  texts: Poe2Texts
  act: Act
}): React.JSX.Element {
  const { of, lines, texts, act } = props
  const { card, unsought } = of
  // Until the person marks something, they are the ones the value came from; then theirs stay.
  const [mine, setMine] = useState<readonly Row[] | null>(null)
  const rows = mine ?? rowsOf(lines, texts)
  return (
    <SearchByLines
      card={card}
      texts={texts}
      rows={rows}
      onRows={setMine}
      compact={of.form === 'column'}
      unsought={unsought && texts.t(UNSOUGHT[unsought])}
      onSearch={(choice) => act({ name: 'whole-search', id: card.id, choice })}
      onOpenSite={() => act({ name: 'item-search', id: card.id })}
    />
  )
}

function Inside({ of, texts, act }: { of: Whole; texts: Poe2Texts; act: Act }): React.JSX.Element {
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
    <Lines key={card.id} of={{ ...of, card }} lines={lines} texts={texts} act={act} />
  )
}

/** Whole in the page whatever its size turns out to be: the button and the cross are at its edges. */
const inView = (x: number, { y, width, height }: Whole['at']): React.CSSProperties => ({
  left: `max(0px, min(${x}px, 100% - ${width}px))`,
  top: `max(0px, min(${y}px, 100% - ${height}px))`,
  width: `min(${width}px, 100%)`,
  height: `min(${height}px, 100%)`
})

/** The column follows the mouse at once, and main says where it stays. */
function usePush(
  { at, form }: Whole,
  act: Act
): {
  x: number
  push: (x: number) => void
  header: React.ComponentProps<'header'>
} {
  const [pushed, setPushed] = useState<number | null>(null)
  const from = useRef<number | null>(null)
  useEffect(() => {
    if (from.current === null) {
      setPushed(null)
    }
  }, [at])
  const x = pushed ?? at.x
  const push = (to: number): void => {
    setPushed(to)
    act({ name: 'whole-push', x: to })
  }
  const end = (): void => {
    if (from.current !== null) {
      from.current = null
      if (pushed !== null) {
        push(pushed)
      }
    }
  }
  return {
    x,
    push,
    header:
      form === 'column'
        ? {
            onPointerDown: (event) => {
              if (event.button === 0 && !(event.target as Element).closest('[data-fixed]')) {
                event.currentTarget.setPointerCapture(event.pointerId)
                from.current = event.clientX - x
              }
            },
            onPointerMove: (event) => {
              if (from.current !== null) {
                const most = Math.max(0, innerWidth - at.width)
                setPushed(Math.min(most, Math.max(0, event.clientX - from.current)))
              }
            },
            onPointerUp: end,
            onPointerCancel: end
          }
        : {}
  }
}

/** The search with all the lines of the item: in a window, or in a column beside the bag of the game. */
export function WholeItem(props: { whole: Whole; texts: Poe2Texts; act: Act }): React.JSX.Element {
  const { whole, texts, act } = props
  const { t } = texts
  const { at, card, form } = whole
  const { x, push, header } = usePush(whole, act)
  const { name, base } = card ? (card.head.said ?? card.head) : { name: null, base: null }
  const gesture = card && (card.kept || card.head.kind === 'jewel') ? sayGesture(card, texts) : null
  // The simple card has no place while the search is there, and it is what says it.
  const put = card?.kept?.is === 'kept' ? sayCard(card, texts) : null
  return (
    <section
      className="copied-item whole-item"
      data-form={form}
      aria-label={t('wholeTitle')}
      style={inView(x, at)}
    >
      <Engraving />
      <header {...header}>
        {card ? <Drawing head={card.head} about={card.about} /> : null}
        <span
          className="copied-name"
          data-rarity={card?.head.rarity}
          data-long={isLongName(name) || undefined}
        >
          <b>{card ? (name ?? t('copiedUnnamed')) : t('wholeTitle')}</b>
          {base ? <small>{base}</small> : null}
        </span>
        {form === 'column' ? (
          <IconButton
            symbol="aside"
            className="whole-push"
            name={t('wholePush')}
            tip="bottom"
            onKeyDown={({ key }) => {
              if (key === 'ArrowLeft' || key === 'ArrowRight') {
                push(x + (key === 'ArrowLeft' ? -STEP : STEP))
              }
            }}
          />
        ) : null}
        <IconButton
          symbol="close"
          data-fixed=""
          name={t('wholeCloses', { keys: whole.shortcut })}
          tip="left"
          onClick={() => act({ name: 'hide' })}
        />
      </header>
      {/* Not beside the name: in the column it would be cut before its last words. */}
      {gesture ? <div className="whole-value">{gesture.text}</div> : null}
      {put ? (
        <div className="whole-value" role="status">
          {[`${put.answer}.`, put.text, sayWayBack(card!, texts)].filter(Boolean).join(' ')}
        </div>
      ) : null}
      {card && (card.price || card.worth) && card.worth?.is !== 'bound' ? (
        <div className="whole-value">
          <ValueLines card={card} texts={texts} withoutCount={card.forSale != null} />
        </div>
      ) : null}
      <Inside of={whole} texts={texts} act={act} />
    </section>
  )
}
