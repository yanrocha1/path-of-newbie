import {
  askingPrices,
  howToAsk,
  isForSale,
  type CopiedItemCard
} from '../../../../shared/poe2/copied-item'
import type { Poe2Texts } from '../i18n/texts'
import { OneLine } from '../prices/OneLine'
import { sayAskFor, sayHowToAsk } from '../prices/price-words'
import { longestServes, sayServes } from './serves-words'

const MOST = { quick: 8888, patient: 9999, currency: 'exalted' } as const

/** The other build it serves or, of one worth selling, how much to ask. Both come after the answer: what
 *  may still be said is there unseen, so that nothing being read moves when it does. */
export function LastLine({
  card,
  texts
}: {
  card: CopiedItemCard
  texts: Poe2Texts
}): React.JSX.Element | null {
  const { result, serves, among = [], asksWorth, kept } = card
  if (!result || kept?.is === 'kept') {
    return null
  }
  const price = askingPrices(card)
  // Only where there was room for a price from the start.
  const how = asksWorth ? howToAsk(card) : null
  const ask = price
    ? sayAskFor(price, texts)
    : how && card.worth?.is === 'range'
      ? sayHowToAsk(how, card.worth, texts)
      : null
  const room = [
    ...among.map((other) => ({ is: 'serves', line: longestServes(other, texts) })),
    ...(asksWorth && isForSale(result)
      ? [{ is: 'ask-for', line: sayAskFor(MOST, texts).short }]
      : [])
  ]
  if (!serves && !ask && room.length === 0) {
    return null
  }
  return (
    <span className="copied-last" role="status">
      {serves ? (
        <span data-is="serves">{sayServes(serves, texts)}</span>
      ) : ask ? (
        <OneLine key={ask.full} data-is="ask-for" {...ask} />
      ) : null}
      {room.map(({ is, line }, at) => (
        <span key={at} data-is={is} aria-hidden="true">
          {line}
        </span>
      ))}
    </span>
  )
}
