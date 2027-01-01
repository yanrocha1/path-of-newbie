import { useRef } from 'react'
import {
  isUnidentified,
  jewelByItself,
  searchOf,
  type CopiedItemCard,
  type CopiedReason,
  type CopiedResult
} from '../../../../shared/poe2/copied-item'
import type { Poe2Texts } from '../i18n/texts'
import { useGameWords } from '../game-tip/use-game-words'
import { piecePicture } from '../build/item-look'
import { GamePicture } from '../pictures/GamePicture'
import { sayLikeness } from '../prices/likeness-words'
import { sayPaid, sayPrice, sayWorth, valueToShow } from '../prices/price-words'
import { sayShare } from '../prices/share-words'
import { ValueLines } from '../prices/ValueLines'
import { Ember } from '../shell/Ember'
import { Icon } from '../shell/Icon'
import { imageNamed, ItemImage } from '../shell/item-images'
import { ItemIcon } from '../shell/ItemIcon'
import { aboutIcon, aboutPicture } from './about-words'
import { CloserLook } from './CloserLook'
import { sayFor } from './copied-for'
import {
  cannotUseYet,
  copiedNotes,
  leadOf,
  sayAlso,
  sayLooking,
  sayMoreWorse
} from './copied-words'
import { isLoss } from './is-loss'
import { sayCard, sayGesture } from './kept-words'
import { LastLine } from './LastLine'
import { sayReasons } from './reason-words'
import { Engraving } from '../system/Engraving'
import { useItemArrives } from './use-item-arrives'
import { useLossesBelow } from './use-losses-below'
import { useCardInWords } from './card-in-words'

export function Drawing({
  head,
  about
}: Pick<CopiedItemCard, 'head'> & {
  about?: CopiedItemCard['about'] | undefined
}): React.JSX.Element {
  const { name, base, kind, rarity } = head
  // A unique has a drawing of its own, and we never show another item's.
  const drawn = rarity === 'unique' ? null : imageNamed(base ?? name ?? '')
  return (
    <span className="copied-image" data-rarity={rarity} data-kind={kind ?? undefined}>
      {drawn ? (
        <ItemImage name={drawn} />
      ) : (
        <GamePicture
          of={
            (about && aboutPicture(about, head)) ??
            piecePicture({ isUnique: rarity === 'unique', name, base })
          }
        >
          {kind ? (
            <ItemIcon kind={kind} size={28} />
          ) : (
            <Icon name={about ? aboutIcon(about) : 'build'} size={28} />
          )}
        </GamePicture>
      )}
    </span>
  )
}

export function Reasons(props: {
  title?: string
  reasons: readonly CopiedReason[]
  texts: Poe2Texts
}): React.JSX.Element | null {
  const { title, reasons, texts } = props
  const { t } = texts
  const words = useGameWords()
  const said = sayReasons(reasons, texts, words)
  if (said.length === 0) {
    return null
  }
  return (
    <div className="copied-reasons" role="group" aria-label={title}>
      {title ? <small>{title}</small> : null}
      <ul>
        {said.map(({ icon, label, before, after, change }) => (
          <li key={label} data-change={change ?? undefined}>
            <Icon name={icon} size={18} />
            <span>{label}</span>
            {after ? (
              <b>
                {before ? (
                  <>
                    <span className="was">
                      <span className="sr-only">{t('before')} </span>
                      {before}
                    </span>
                    <span className="sr-only">{t('after')} </span>
                  </>
                ) : null}
                <span
                  className="is po-change"
                  data-turn={change === 'gain' ? 'better' : change === 'loss' ? 'worse' : 'same'}
                >
                  {after}
                </span>
              </b>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  )
}

export const isWhose = (why: string): boolean =>
  why === 'character-without-build' || why === 'which-build' || why === 'which-character'

/** What is gained apart from what is lost only when the person has to choose. */
export function Changes(props: {
  of: Pick<CopiedResult, 'answer' | 'reasons'>
  texts: Poe2Texts
}): React.JSX.Element {
  const { of, texts } = props
  const { answer, reasons } = of
  const { t } = texts
  return answer === 'trade-off' ? (
    <>
      <Reasons
        title={t('copiedGives')}
        reasons={reasons.filter((one) => !isLoss(one))}
        texts={texts}
      />
      <Reasons title={t('copiedTakes')} reasons={reasons.filter(isLoss)} texts={texts} />
    </>
  ) : (
    <Reasons reasons={reasons} texts={texts} />
  )
}

function Also(props: {
  also: NonNullable<CopiedResult['also']>
  texts: Poe2Texts
}): React.JSX.Element {
  const { also, texts } = props
  const { title, text } = sayAlso(also, texts)
  const moreWorse = sayMoreWorse(also.moreWorse, texts)
  return (
    <section className="copied-also" aria-label={title}>
      <h4>{title}</h4>
      <p>{text}</p>
      <Reasons reasons={also.needs} texts={texts} />
      <Changes of={also} texts={texts} />
      {moreWorse ? <p>{moreWorse}</p> : null}
    </section>
  )
}

function Found(props: {
  card: CopiedItemCard
  texts: Poe2Texts
  settle?: React.ReactNode
}): React.JSX.Element {
  const { texts, settle } = props
  const card = useCardInWords(props.card)
  const { t } = texts
  const { result } = card
  const ofJewel =
    card.head.kind === 'jewel' && !isUnidentified(card.text)
      ? jewelByItself(card.text, Infinity).reasons
      : null
  // Here there is room for every line.
  const alone =
    result?.alone && (ofJewel || result.alone.rest) ? { ...result.alone, more: 0 } : result?.alone
  const said = sayCard({ ...card, result: result && { ...result, alone: alone ?? null } }, texts)
  if (!result || !said) {
    return (
      <>
        <p className="copied-looking" role="status">
          <Ember moving size={22} />
          {sayLooking(card, texts)}
        </p>
        {card.soon ? (
          <Reasons
            title={t('aloneGives')}
            reasons={ofJewel ?? [...card.soon.gives, ...(card.soon.rest ?? [])]}
            texts={texts}
          />
        ) : null}
      </>
    )
  }
  const { tone, icon, answer } = said
  const { text, lead } = leadOf(said.text)
  const { needs, reasons } = result
  const ofLater = cannotUseYet(result) && reasons.some((one) => one.is !== 'mod')
  const notes = copiedNotes({ ...card, result }, texts)
  const whom = sayFor(result, texts)
  const gesture = sayGesture(card, texts)
  return (
    <>
      <div className="copied-answer" data-tone={tone} role="status">
        <h3>
          <Icon name={icon} size={26} inherit />
          {answer}
        </h3>
        <Reasons reasons={needs} texts={texts} />
        {text ? <p>{text}</p> : null}
        {whom ? <small className="copied-for">{whom}</small> : null}
        {/* How much to ask is of the app's own value, and never beside another one. */}
        <LastLine
          card={card.adjusted?.found ? { ...card, worth: undefined } : card}
          texts={texts}
        />
        {result.why && isWhose(result.why) && settle ? (
          <div className="copied-settle">{settle}</div>
        ) : null}
      </div>
      {ofLater ? <p className="copied-when">{t('copiedWhenAble')}</p> : null}
      {lead ? <p className="copied-lead">{lead}</p> : null}
      <Changes
        of={
          result.alone
            ? { ...result, reasons: ofJewel ?? [...reasons, ...(result.alone.rest ?? [])] }
            : result
        }
        texts={texts}
      />
      {ofJewel && !result.alone ? (
        <Reasons title={t('aloneGives')} reasons={ofJewel} texts={texts} />
      ) : null}
      {result.also ? <Also also={result.also} texts={texts} /> : null}
      {notes.length > 0 ? (
        <ul className="copied-notes">
          {notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      ) : null}
      {gesture ? (
        <p className="copied-gesture" data-is={gesture.is}>
          {gesture.text}
        </p>
      ) : null}
    </>
  )
}

/** The value to show: the one of the lines the person chose, while there is one. */
export const asAdjusted = (card: CopiedItemCard): CopiedItemCard =>
  card.adjusted?.found ? { ...card, price: undefined, worth: card.adjusted.found.worth } : card

/** The person asked for more than the item has. */
export const asksAbove = ({ adjusted }: CopiedItemCard): boolean =>
  adjusted?.found?.worth.is === 'range' && adjusted.found.chose.some(({ isAbove }) => isAbove)

/** So the value is not of ones like it. "From there up" already says that the item may be worth more. */
export const isOfBetter = (card: CopiedItemCard): boolean => {
  const worth = card.adjusted?.found?.worth
  return asksAbove(card) && worth?.is === 'range' && !worth.atLeast
}

function Value({
  card: whole,
  texts,
  onCheck
}: {
  card: CopiedItemCard
  texts: Poe2Texts
  onCheck?: (() => void) | undefined
}): React.JSX.Element | null {
  const card = asAdjusted(whole)
  const chose = whole.adjusted?.found?.chose
  const value = valueToShow(card)
  const price = value.price && sayPrice(value.price, texts)
  const seen = !price && value.worth ? sayWorth(value.worth, texts).seen : null
  const alike = !price && value.worth ? sayLikeness(value.worth, texts) : []
  // Only in the app's own card.
  const paid = onCheck && card.paid ? sayPaid(card.paid, texts) : null
  return card.price || card.worth || paid ? (
    <div className="copied-price" aria-live="polite">
      <ValueLines card={card} texts={texts} large />
      {chose ? (
        <small className="copied-mine">{texts.t('adjustMine', { n: texts.n(chose.length) })}</small>
      ) : null}
      {asksAbove(whole) ? (
        <small className="copied-mine">
          {texts.t(isOfBetter(whole) ? 'adjustBetter' : 'adjustAbove')}
        </small>
      ) : null}
      {price?.about ? (
        <small>{[price.warning, price.about].filter(Boolean).join(' ')}</small>
      ) : seen ? (
        <small>{seen}</small>
      ) : null}
      {alike.map((line) => (
        <small key={line}>{line}</small>
      ))}
      {paid ? <small className="copied-paid">{paid}</small> : null}
      {onCheck ? <CloserLook card={card} texts={texts} onCheck={onCheck} /> : null}
    </div>
  ) : null
}

/** The letters of these are smaller and take two lines, so that they are read whole. */
export const isLongName = (name: string | null): boolean => (name?.length ?? 0) > 20

/** What the app found of the item copied last. It works in the app and in the small window, so its
 *  words and what its buttons do come from outside. */
export function CopiedItem(props: {
  card: CopiedItemCard
  texts: Poe2Texts
  /** With the mouse going to the game, nothing here can be pressed. */
  still?: boolean
  /** An answer of before, in a list: nothing more comes, and what is around it closes it. */
  past?: boolean
  /** How to say that the person wears it. */
  wear?: React.ReactNode
  /** How to say which build is being played, when the answer waits for that. */
  settle?: React.ReactNode
  /** Without it, asking is somewhere else. */
  onAsk?: (() => void) | undefined
  onSearch: () => void
  /** Only in the app's own window: over the game nothing asks the trade site again. */
  onCheck?: (() => void) | undefined
  /** How to choose the lines that count; only there too. */
  adjust?: React.ReactNode
  onClose?: () => void
}): React.JSX.Element {
  const { card, texts, still = false, past = false } = props
  const { t } = texts
  // The person knows it by the name their game shows.
  const { name, base } = card.head.said ?? card.head
  // Offered only where a price may matter; the person opens it.
  const search = !still && searchOf(card) !== null
  // Not identified, it is not kept: it says nothing of what it gives.
  const wear = still || isUnidentified(card.text) ? null : props.wear
  const share = sayShare(card, texts)
  const root = useRef<HTMLElement>(null)
  useItemArrives(root, {
    id: card.id,
    tone: sayCard(card, texts)?.tone ?? null
  })
  const { list, below, count } = useLossesBelow(card.result)
  const moreWorse = sayMoreWorse((card.result?.moreWorse ?? 0) + below, texts)
  return (
    <section ref={root} className="copied-item" aria-label={t('copiedTitle')}>
      <Engraving />
      <header>
        <Drawing head={card.head} about={card.about} />
        <span
          className="copied-name"
          data-rarity={card.head.rarity}
          data-long={isLongName(name) || undefined}
        >
          <b>{name ?? t('copiedUnnamed')}</b>
          {base ? <small>{base}</small> : null}
        </span>
        {card.result && !still && props.onAsk ? (
          <button
            type="button"
            className="copied-ask"
            aria-label={t('copiedAsk')}
            title={t('copiedAskText')}
            onClick={props.onAsk}
          >
            <Icon name="send" size={16} />
            <span>{t('copiedAsk')}</span>
          </button>
        ) : null}
        {still || past ? null : (
          <button
            type="button"
            className="copied-close"
            aria-label={t('copiedClose')}
            title={t('copiedClose')}
            onClick={props.onClose}
          >
            <Icon name="close" size={16} />
          </button>
        )}
      </header>
      {/* The words scroll in a small window; the buttons and how much more gets worse are always there. */}
      <div ref={list} className="copied-found" onScroll={count}>
        <Value card={card} texts={texts} onCheck={props.onCheck} />
        {share ? (
          <p className="copied-share" title={share.tip}>
            {share.line}
            {share.beside ? <small>{share.beside}</small> : null}
          </p>
        ) : null}
        {props.adjust}
        {card.result &&
        !card.about &&
        !card.price &&
        !card.worth &&
        !card.asksWorth &&
        !card.whole &&
        card.head.rarity !== 'unique' ? (
          <div className="copied-price">
            <small>{t('priceNone')}</small>
          </div>
        ) : null}
        {past && !card.result ? null : (
          <Found card={card} texts={texts} settle={still ? null : props.settle} />
        )}
      </div>
      {search || moreWorse || wear ? (
        <footer>
          {moreWorse ? <p>{moreWorse}</p> : null}
          {search ? (
            <button
              type="button"
              aria-label={t('copiedSearch')}
              title={t('copiedSearchText')}
              onClick={props.onSearch}
            >
              <Icon name="openOutside" size={16} />
              <span>{t('copiedSearch')}</span>
              <span className="short">{t('copiedSearchShort')}</span>
            </button>
          ) : null}
          {wear}
        </footer>
      ) : null}
    </section>
  )
}
