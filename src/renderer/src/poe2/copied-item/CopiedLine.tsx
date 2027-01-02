import { useRef } from 'react'
import { ChevronDown } from 'lucide-react'
import type { CopiedItemCard } from '../../../../shared/poe2/copied-item'
import type { Poe2Texts } from '../i18n/texts'
import { useText } from '../i18n/use-text'
import { sayPrice, sayWorth, shortValue, valueToShow } from '../prices/price-words'
import { Ember } from '../shell/Ember'
import { Icon } from '../shell/Icon'
import { Drawing } from './CopiedDrawing'
import { asAdjusted, isLongName, isOfBetter } from './CopiedItem'
import { askOfCopied, closeCopied } from './copied-item-store'
import { sayCard } from './kept-words'
import { useItemArrives } from './use-item-arrives'
import { useCardInWords } from './card-in-words'

/** Without a word beside the number, where even the name has little room. */
function bareValue(card: CopiedItemCard, texts: Poe2Texts): string | null {
  const { worth, price } = valueToShow(card)
  // Of a pile, what one is worth: with both there is no room for the name.
  const one = price?.is === 'price' ? { ...price, pile: 1 } : price
  const said = one ? sayPrice(one, texts) : worth && sayWorth(worth, texts)
  return said?.known ? said.value : null
}

function Value(props: {
  card: CopiedItemCard
  texts: Poe2Texts
  isBare: boolean
}): React.JSX.Element | null {
  const { texts, isBare } = props
  const card = asAdjusted(props.card)
  const { t } = texts
  const value = (isBare ? bareValue : shortValue)(card, texts)
  if (value) {
    return (
      <b className="copied-value">
        {value}
        {props.card.adjusted?.found ? (
          <small className="copied-mine">
            {t(isOfBetter(props.card) ? 'adjustBetterShort' : 'adjustMineShort')}
          </small>
        ) : null}
      </b>
    )
  }
  const { worth } = card
  if (worth?.is === 'looking' || worth?.is === 'queued') {
    return (
      <span className="copied-value" title={t('worthLooking')}>
        <Ember moving size={16} />
      </span>
    )
  }
  // What belongs to the character has no price to miss.
  return card.result && card.about?.type !== 'quest' ? (
    <span className="copied-value">{t('copiedNoValue')}</span>
  ) : null
}

/** The copied item while the conversation needs the room: what to do with it and what it is worth.
 *  Everything else is one press away, or already on the other side of the window. */
export function CopiedLine(props: {
  card: CopiedItemCard
  /** All in one line; else its name has a row of its own. */
  isLine: boolean
  /** Null while the whole answer is beside it. */
  onOpen: (() => void) | null
}): React.JSX.Element {
  const { card, isLine, onOpen } = props
  const texts = useText()
  const { t } = texts
  const { name, base } = card.head.said ?? card.head
  const said = sayCard(useCardInWords(card), texts)
  const root = useRef<HTMLElement>(null)
  useItemArrives(root, { id: card.id, tone: said?.tone ?? null })
  const answer = said?.answer ?? t('copiedLooking')
  const whole = [name, answer].filter(Boolean).join(' · ')
  const who = (
    <span
      className="copied-name"
      data-rarity={card.head.rarity}
      data-long={isLongName(name) || undefined}
    >
      <b>{name ?? t('copiedUnnamed')}</b>
      {base && !isLine ? <small>{base}</small> : null}
    </span>
  )
  const answered = (
    <span className="copied-said" data-tone={said?.tone}>
      {answer}
    </span>
  )
  const ask = card.result ? (
    <button
      type="button"
      className="copied-ask"
      aria-label={t('copiedAsk')}
      title={t('copiedAskText')}
      onClick={() => askOfCopied(card.id, texts)}
    >
      <Icon name="send" size={16} />
      <span className={isLine ? 'sr-only' : undefined}>{t('copiedAsk')}</span>
    </button>
  ) : null
  const value = <Value card={card} texts={texts} isBare={isLine} />
  const found = (
    <>
      {isLine ? (
        <>
          <Drawing head={card.head} about={card.about} />
          <span className="copied-words">
            {who}
            {answered}
            {value}
          </span>
        </>
      ) : (
        <span className="copied-words">
          {answered}
          {value}
        </span>
      )}
    </>
  )
  const row = onOpen ? (
    <button
      type="button"
      className="copied-row"
      title={`${whole}. ${t('copiedOpen')}`}
      onClick={onOpen}
    >
      {found}
      {isLine ? null : <span className="copied-more">{t('copiedOpen')}</span>}
      <ChevronDown size={16} aria-hidden />
    </button>
  ) : (
    <div className="copied-row" title={whole}>
      {found}
    </div>
  )
  return (
    <section
      ref={root}
      className="copied-item copied-line"
      data-line={isLine}
      aria-label={t('copiedTitle')}
    >
      {isLine ? (
        <>
          {row}
          {ask}
        </>
      ) : (
        <>
          <header>
            <Drawing head={card.head} about={card.about} />
            {who}
            {ask}
            <button
              type="button"
              className="copied-close"
              aria-label={t('copiedClose')}
              title={t('copiedClose')}
              onClick={() => closeCopied(card.id)}
            >
              <Icon name="close" size={16} />
            </button>
          </header>
          {row}
        </>
      )}
      {/* What is inside a button is not read aloud when it changes. */}
      <p className="sr-only" role="status">
        {whole}
      </p>
    </section>
  )
}
