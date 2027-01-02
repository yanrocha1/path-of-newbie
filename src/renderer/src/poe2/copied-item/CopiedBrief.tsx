import { useRef } from 'react'
import {
  searchOf,
  type CopiedItemCard,
  type CopiedReason
} from '../../../../shared/poe2/copied-item'
import type { Poe2Texts } from '../i18n/texts'
import { sayShare } from '../prices/share-words'
import { ShortValue } from '../prices/ValueLines'
import { Ember } from '../shell/Ember'
import { Icon } from '../shell/Icon'
import { sayGives } from './alone-words'
import { mostToldOf } from './brief-reasons'
import { Drawing } from './CopiedDrawing'
import { asAdjusted, Changes, isLongName, isOfBetter, isWhose, Reasons } from './CopiedItem'
import { leadOf, sayAlso, sayLooking, sayMoreWorse } from './copied-words'
import { sayCard, sayGesture } from './kept-words'
import { LastLine } from './LastLine'
import { Engraving } from '../system/Engraving'
import { useItemArrives } from './use-item-arrives'
import { useLossesBelow } from './use-losses-below'
import { useCardInWords } from './card-in-words'

const NONE: readonly CopiedReason[] = []

/** The answer beside the game: the verdict, the value, at most four numbers and what to do. The rest
 *  is one press away, in the whole card. */
export function CopiedBrief(props: {
  card: CopiedItemCard
  texts: Poe2Texts
  /** How to say that the person wears it. */
  wear?: React.ReactNode
  /** How to say which build is being played, when the answer waits for that. */
  settle?: React.ReactNode
  onSearch: () => void
  onWhole?: () => void
  onClose: () => void
}): React.JSX.Element {
  const { card, texts, wear, settle, onSearch, onWhole, onClose } = props
  const { t } = texts
  const { result, soon } = card
  const { name, base } = card.head.said ?? card.head
  const said = sayCard(useCardInWords(card), texts)
  const gesture = sayGesture(card, texts, Boolean(wear))
  const told = mostToldOf(result?.needs ?? NONE, result?.reasons ?? NONE)
  const share = sayShare(card, texts)
  const root = useRef<HTMLElement>(null)
  useItemArrives(root, { id: card.id, tone: said?.tone ?? null })
  const { list, below, isAll, count } = useLossesBelow(result)
  const moreWorse = sayMoreWorse((result?.moreWorse ?? 0) + told.moreWorse + below, texts, isAll)
  // Said right under it: what is missing for the swap, and what it gives beside what it takes.
  const { text, lead } = leadOf(
    (said?.text ?? '')
      .replace(t('copiedShortText'), '')
      .replace(result?.answer === 'trade-off' ? `${t('copiedChoice')}.` : '', '')
      .trim()
  )
  const search = searchOf(card) !== null
  return (
    <section ref={root} className="copied-item copied-brief" aria-label={t('copiedTitle')}>
      <Engraving />
      <header>
        <Drawing head={card.head} about={card.about} />
        <span
          className="copied-name"
          data-rarity={card.head.rarity}
          data-long={isLongName(name) || undefined}
        >
          <b title={[name, share?.tip].filter(Boolean).join('. ') || undefined}>
            {name ?? t('copiedUnnamed')}
          </b>
          {base ? <small>{base}</small> : null}
          {share ? <small title={share.tip}>{share.short}</small> : null}
        </span>
        {onWhole ? (
          <button type="button" className="copied-whole" onClick={onWhole}>
            {t('copiedOpen')}
          </button>
        ) : null}
        <button
          type="button"
          className="copied-close"
          aria-label={t('copiedClose')}
          title={t('copiedClose')}
          onClick={onClose}
        >
          <Icon name="close" size={16} />
        </button>
      </header>
      <div ref={list} className="copied-found" onScroll={count}>
        {result && said ? (
          <>
            <div className="copied-answer" data-tone={said.tone} role="status">
              <h3>
                <Icon name={said.icon} size={22} inherit />
                {said.answer}
              </h3>
              <ShortValue card={asAdjusted(card)} texts={texts} />
              {card.adjusted?.found ? (
                <small className="copied-mine">
                  {t(isOfBetter(card) ? 'adjustBetterShort' : 'adjustMineShort')}
                </small>
              ) : null}
              {text ? (
                <p title={text} data-missed={result.missed.length > 0 || undefined}>
                  {text}
                </p>
              ) : null}
              {result.also ? <p>{sayAlso(result.also, texts).title}</p> : null}
              <LastLine
                card={card.adjusted?.found ? { ...card, worth: undefined } : card}
                texts={texts}
              />
              {gesture?.is === 'not-kept' ? (
                <p className="copied-gesture" data-is="not-kept">
                  {gesture.text}
                </p>
              ) : null}
              {result.why && isWhose(result.why) && settle ? (
                <div className="copied-settle">{settle}</div>
              ) : null}
            </div>
            {told.needs.length + told.reasons.length > 0 ? (
              <div className="copied-told" data-answer={result.answer}>
                <Reasons reasons={told.needs} texts={texts} />
                {lead && told.reasons.length > 0 ? <p className="copied-lead">{lead}</p> : null}
                <Changes of={{ answer: result.answer, reasons: told.reasons }} texts={texts} />
              </div>
            ) : null}
          </>
        ) : (
          <>
            <p className="copied-looking" role="status">
              <Ember moving size={22} />
              {sayLooking(card, texts)}
            </p>
            {soon ? (
              <div className="copied-told">
                <Reasons title={sayGives(soon.more, texts)} reasons={soon.gives} texts={texts} />
              </div>
            ) : null}
          </>
        )}
      </div>
      {search || moreWorse || wear ? (
        <footer>
          {moreWorse ? <p>{moreWorse}</p> : null}
          {search ? (
            <button
              type="button"
              className="copied-search"
              aria-label={t('copiedSearch')}
              title={t('copiedSearchText')}
              onClick={onSearch}
            >
              <Icon name="openOutside" size={16} />
              <span>{t('copiedSearchShort')}</span>
            </button>
          ) : null}
          {wear}
        </footer>
      ) : null}
    </section>
  )
}
