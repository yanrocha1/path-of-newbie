import { tradePage } from '../web/trade-page'

/** `item`: opens only that item, or others equal to it. `few`: opens it, maybe among a few. `search`: an open
 *  search. `exchange`: where currency is exchanged. */
const OPENS = ['item', 'few', 'search', 'exchange'] as const

export type TradeOffer = {
  readonly opens: (typeof OPENS)[number]
  readonly link: string
  /** Absent for a search. */
  readonly title?: string
  readonly amount?: number
  readonly currency?: string
  /** An open search for others like it, for when somebody else buys it first. */
  readonly spare?: string
}

const START = '[trade-link] '
/** Without quotes or spaces, it is the same after an AI program wraps the answer in JSON. */
const RECEIPT = /\[trade-link\] ([\w%.~!*'()-]+)/
const ONLY_LINKS = [
  'https://pathofexile2.com/trade/search/poe2/',
  'https://www.pathofexile.com/trade2/exchange/poe2/'
]

/** First line of an answer with a link; the conversation shows it as a button. */
export const linkReceipt = (offer: TradeOffer): string =>
  `${START}${encodeURIComponent(JSON.stringify(offer))}`

const isOurs = (link: unknown): link is string =>
  typeof link === 'string' &&
  ONLY_LINKS.some((one) => link.startsWith(one)) &&
  tradePage(link) !== null

/** More than one when a whole set goes to the person, in the order to buy it. */
export const tradeOffersIn = (output: string): readonly TradeOffer[] =>
  [...output.matchAll(new RegExp(RECEIPT, 'g'))].flatMap(([, written = '']) => read(written) ?? [])

export const offerIn = (output: string): TradeOffer | null => tradeOffersIn(output)[0] ?? null

function read(written: string): TradeOffer | null {
  try {
    const raw = JSON.parse(decodeURIComponent(written)) as Partial<Record<string, unknown>>
    const opens = OPENS.find((one) => one === raw.opens)
    const { link, title, amount, currency, spare } = raw
    if (!opens || !isOurs(link)) {
      return null
    }
    return {
      opens,
      link,
      ...(typeof title === 'string' && { title }),
      ...(typeof amount === 'number' && typeof currency === 'string' && { amount, currency }),
      ...(isOurs(spare) && { spare })
    }
  } catch {
    return null
  }
}
