import type { CopiedItemCard, LastValue } from '../../../../shared/poe2/copied-item'
import type { PanelView } from '../../../../shared/poe2/windows/panel'
import { Drawing } from '../copied-item/CopiedItem'
import type { PlayingView } from '../../../../shared/poe2/windows/playing'
import { act } from '../glance/MiniNotice'
import type { Poe2Texts, TextKey } from '../i18n/texts'
import { sayAge } from '../last-values/value-age'
import { copiedHere } from '../playing/PlayingCopied'
import { WearPlaying } from '../playing/WearPlaying'
import { sayPrice, sayWorth, valueToShow } from '../prices/price-words'
import { ValueLines } from '../prices/ValueLines'

const nameOf = ({ head }: Pick<LastValue['card'], 'head'>, { t }: Poe2Texts): string =>
  (head.said ?? head).name ?? t('copiedUnnamed')

const UNSOUGHT = { off: 'panelValueOff', untold: 'panelValueUntold' } as const

/** Never "no value": who is new would take it for an item that is worth nothing. */
const whyNoValue = ({ last, unsought }: PanelView): TextKey =>
  unsought ? UNSOUGHT[unsought] : last?.card.asksWorth ? 'worthLooking' : 'panelNoValue'

function LastItem(props: {
  view: PanelView
  copied: CopiedItemCard | null
  playing: PlayingView | null
  texts: Poe2Texts
}): React.JSX.Element {
  const { view, copied, playing, texts } = props
  const { t } = texts
  const { last } = view
  if (!last) {
    return <p className="pn-say">{t(view.copies ? 'panelCopy' : 'panelCopyOff')}</p>
  }
  const { card, at } = last
  const { base } = card.head.said ?? card.head
  const hasValue = Boolean(card.price || card.worth)
  const mine = copied?.id === card.id && playing ? copiedHere(playing, copied) : null
  const under = view.isAdjusted ? t('panelNotAdjusted') : base
  return (
    <section className="pn-last">
      <header>
        <Drawing head={card.head} about={card.about} />
        <span className="copied-name" data-rarity={card.head.rarity}>
          <b>{nameOf(card, texts)}</b>
          {under ? <small>{under}</small> : null}
        </span>
        {at === null || !hasValue ? null : <small className="pn-quiet">{sayAge(at, texts)}</small>}
      </header>
      <div className="copied-price pn-value">
        {hasValue ? (
          <ValueLines card={card} texts={texts} large />
        ) : (
          <span>{t(whyNoValue(view))}</span>
        )}
      </div>
      {playing && mine ? (
        <WearPlaying view={playing} texts={texts} act={act} card={mine} choosesInApp />
      ) : null}
    </section>
  )
}

/** The same number and the same trust the card gave it. */
function BeforeRow({ of, texts }: { of: LastValue; texts: Poe2Texts }): React.JSX.Element | null {
  const { t } = texts
  const { card, at } = of
  const { worth, price } = valueToShow(card)
  const said =
    worth && !price
      ? sayWorth(worth, texts)
      : price?.is === 'price'
        ? sayPrice({ ...price, pile: 1 }, texts)
        : null
  if (!said) {
    return null
  }
  const isWeak = 'isWeak' in said ? said.isWeak : said.warning !== null
  const trust =
    'trust' in said
      ? said.trust
      : t(
          said.warning
            ? 'trustLow'
            : card.head.rarity === 'unique'
              ? 'priceOfName'
              : 'priceEstimated'
        ).toLowerCase()
  return (
    <li>
      <Drawing head={card.head} about={card.about} />
      <span>
        <b>{nameOf(card, texts)}</b>
        <small>{sayAge(at, texts)}</small>
      </span>
      <span>
        <b>{said.value}</b>
        {trust ? <small data-weak={isWeak || undefined}>{trust}</small> : null}
      </span>
    </li>
  )
}

/** What was copied in the game: the last one in large letters, and the others by what they are worth. */
export function PanelItems(props: {
  view: PanelView
  /** The one copied last, whole. */
  copied: CopiedItemCard | null
  playing: PlayingView | null
  texts: Poe2Texts
}): React.JSX.Element {
  const { view, texts } = props
  const { t } = texts
  const { before, isDearestFirst } = view
  return (
    <div className="pn-scroll">
      <LastItem {...props} />
      {before.length > 0 ? (
        <section>
          <p className="pn-head">
            <b>{t('panelBefore')}</b>
            {isDearestFirst ? <span className="pn-quiet">{t('panelDearest')}</span> : null}
          </p>
          <ul className="pn-items">
            {before.map((one) => (
              <BeforeRow key={one.card.id} of={one} texts={texts} />
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  )
}
