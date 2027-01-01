import type { CopiedItemCard } from '../../../../shared/poe2/copied-item'
import type { Poe2Texts } from '../i18n/texts'
import { CoinLine } from './CoinLine'
import { otherCoins, sayPrice, sayWorth, valueToShow, type WorthWords } from './price-words'

/** Only the name of a unique was counted, not its own numbers. */
const nameOfPrice = ({ head }: Pick<CopiedItemCard, 'head'>): 'priceOfName' | 'priceEstimated' =>
  head.rarity === 'unique' ? 'priceOfName' : 'priceEstimated'

/** What a copied item is worth, in the same words on the card, over the game and in Playing. Each of
 *  them says how it looks. */
export function ValueLines(props: {
  card: Pick<CopiedItemCard, 'head' | 'price' | 'worth'>
  texts: Poe2Texts
  /** The number on its own, and under it how far to trust it. */
  large?: boolean
  /** How many are for sale is said beside it. */
  withoutCount?: boolean
}): React.JSX.Element | null {
  const { card, texts, large = false, withoutCount = false } = props
  const { t } = texts
  const value = valueToShow(card)
  const price = value.price && sayPrice(value.price, texts)
  const worth = value.worth && sayWorth(value.worth, texts)
  if (!price && !worth) {
    return null
  }
  if (large) {
    return <LargeValue {...props} />
  }
  if (price) {
    return (
      <>
        <span className="value-line">
          {t(nameOfPrice(card))}: {price.known ? <b>{price.value}</b> : price.value}
          {price.warning ? <em> · {t('trustLow')}</em> : null}
          {worth ? ` · ${worth.value}` : null}
        </span>
        <Others card={card} texts={texts} />
      </>
    )
  }
  return worth ? (
    <>
      <span className="value-line">
        {t(worth.title)}: {worth.known ? <b>{worth.value}</b> : worth.value}
        {worth.of ? ` · ${worth.of}` : null}
        <Trust of={worth} />
        {worth.about && !withoutCount ? (
          <>
            {' · '}
            <span className="value-about">{worth.about}</span>
          </>
        ) : null}
      </span>
      <Others card={card} texts={texts} />
    </>
  ) : null
}

/** Only what is not to be trusted stands out. */
const Trust = ({
  of: { trust, isWeak }
}: {
  of: Pick<WorthWords, 'trust' | 'isWeak'>
}): React.JSX.Element | null => (trust ? isWeak ? <em> · {trust}</em> : <> · {trust}</> : null)

/** Under the main coin, smaller. */
function Others(props: {
  card: Pick<CopiedItemCard, 'price' | 'worth'>
  texts: Poe2Texts
  children?: React.ReactNode
}): React.JSX.Element | null {
  const { card, texts, children } = props
  const others = otherCoins(card, texts)
  return others ? (
    <CoinLine key={others.full} coins={others}>
      {children}
    </CoinLine>
  ) : null
}

function LargeValue({ card, texts }: Parameters<typeof ValueLines>[0]): React.JSX.Element {
  const { t } = texts
  const value = valueToShow(card)
  const worth = value.worth && sayWorth(value.worth, texts)
  if (value.price?.is !== 'price') {
    return worth?.known ? (
      <>
        <b data-from={(value.worth?.is === 'range' && value.worth.atLeast) || undefined}>
          {worth.value}
        </b>
        <Others card={card} texts={texts} />
        <small>
          {[t(worth.title), worth.of, worth.about].filter(Boolean).join(' · ')}
          <Trust of={worth} />
        </small>
      </>
    ) : (
      <span>
        {t('worthTitle')}: {worth?.value ?? (value.price && sayPrice(value.price, texts).value)}
      </span>
    )
  }
  const { price } = value
  const one = sayPrice({ ...price, pile: 1 }, texts)
  const isJoined = worth !== undefined && one.others !== null
  const name = t(nameOfPrice(card))
  const what = (
    <>
      {price.pile && price.pile > 1
        ? sayPrice(price, texts).value
        : isJoined
          ? name.toLowerCase()
          : name}
      {one.warning ? <em> · {t('trustLow')}</em> : null}
    </>
  )
  // Why there is no better value may take two lines, and the card never grows for it.
  return isJoined ? (
    <>
      <b>{one.value}</b>
      <Others card={card} texts={texts}>
        {' · '}
        {what}
      </Others>
      <small className="value-why">{worth.value}</small>
    </>
  ) : (
    <>
      <b>{one.value}</b>
      <Others card={card} texts={texts} />
      <small>
        {what}
        {worth ? ` · ${worth.value}` : null}
      </small>
    </>
  )
}

/** In one line of the narrowest card, so with the short words: the whole ones are its tooltip. A longer
 *  value goes on to a second line, and no part of it is broken or cut. The line of the other coins is
 *  there before they come, so that nothing under it moves. */
export function ShortValue({
  card,
  texts
}: {
  card: Pick<CopiedItemCard, 'head' | 'price' | 'worth' | 'asksWorth'>
  texts: Poe2Texts
}): React.JSX.Element | null {
  const { t } = texts
  const value = valueToShow(card)
  const price = value.price && sayPrice(value.price, texts)
  const worth = value.worth && sayWorth(value.worth, texts)
  const shown = price?.known ? price : worth?.known ? worth : null
  const others = otherCoins(card, texts) ? (
    <Others card={card} texts={texts} />
  ) : card.asksWorth ? (
    <span className="value-coins" aria-hidden="true" />
  ) : null
  if (!shown) {
    return (
      <>
        <ValueLines card={card} texts={texts} />
        {others}
      </>
    )
  }
  const isPrice = shown === price
  // From so much up is no longer what they ask.
  const isLike = !isPrice && worth?.title === 'worthLike'
  const title = t(isPrice ? nameOfPrice(card) : (worth?.title ?? 'worthLike'))
  const trust = isPrice ? (price?.warning ? t('trustLow') : null) : worth?.trust
  const isWeak = isPrice || worth?.isWeak === true
  const parts = [
    <>
      {isLike ? `${t('worthAsked')} ` : null}
      <b>{shown.value}</b>
    </>,
    ...(!isPrice && worth?.of ? [worth.of] : []),
    ...(trust ? [isWeak ? <em>{trust}</em> : trust] : []),
    ...(isPrice ? [title.toLowerCase()] : [])
  ]
  return (
    <>
      <span
        className="value-line"
        title={[`${title}: ${shown.value}`, trust].filter(Boolean).join(' · ')}
      >
        {parts.map((part, at) => (
          <span key={at} className="value-part">
            {at > 0 ? <span className="value-dot"> · </span> : null}
            {part}
          </span>
        ))}
      </span>
      {others}
    </>
  )
}
