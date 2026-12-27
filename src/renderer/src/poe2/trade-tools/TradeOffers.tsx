import { tradePage } from '../../../../shared/poe2/web/trade-page'
import type { TradeOffer } from '../../../../shared/poe2/trade-tools/link-receipt'
import { useText } from '../i18n/use-text'
import type { Poe2Texts } from '../i18n/texts'
import { sayCurrency } from '../prices/price-words'
import { openOutside } from '../screens/open-outside'
import { Icon } from '../shell/Icon'
import '../styles/poe2-trade-offers.css'

const sayPrice = ({ amount, currency }: TradeOffer, { n }: Poe2Texts): string | null =>
  amount === undefined || currency === undefined ? null : `${n(amount, 2)} ${sayCurrency(currency)}`

function open(link: string): void {
  const address = tradePage(link)
  if (address) {
    openOutside(address)
  }
}

/** What the AI chose for the person to buy, each a button that opens it in their own browser. Never a
 *  list of what is for sale. */
export function TradeOffers(props: {
  offers: readonly TradeOffer[]
  searching: boolean
}): React.JSX.Element | null {
  const { offers, searching } = props
  const texts = useText()
  const { t } = texts
  if (offers.length === 0 && !searching) {
    return null
  }
  return (
    <div className="trade-offers">
      {searching ? <p role="status">{t('tradeSearching')}</p> : null}
      {offers.map((offer) => {
        const { link, title, spare } = offer
        const price = sayPrice(offer, texts)
        return (
          <div key={link}>
            <button
              type="button"
              title={
                offer.opens === 'exchange'
                  ? undefined
                  : t(offer.opens === 'item' ? 'tradeOpensOne' : 'tradeOpensMore')
              }
              onClick={() => open(link)}
            >
              <Icon name="openOutside" size={16} />
              <span>
                {title ?? t(offer.opens === 'exchange' ? 'tradeOpenExchange' : 'tradeOpenSearch')}
                {title ? <small>{t('tradeOpenThere')}</small> : null}
              </span>
              {price ? <b>{price}</b> : null}
            </button>
            {spare ? (
              <button
                type="button"
                className="trade-spare"
                title={t('tradeOpensMore')}
                onClick={() => open(spare)}
              >
                {t('tradeSpare')}
              </button>
            ) : null}
          </div>
        )
      })}
    </div>
  )
}
