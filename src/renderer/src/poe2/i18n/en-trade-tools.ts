import type { ptTradeTools } from './pt-trade-tools'

export const enTradeTools: Record<keyof typeof ptTradeTools, string> = {
  tradeSearching: 'Looking for one on sale…',
  tradeOpenThere: 'Open on the trade site',
  tradeOpenSearch: 'See the search on the trade site',
  tradeOpenExchange: 'Open the currency exchange of the site',
  tradeSpare: 'Already sold? See others like it',
  tradeOpensOne: 'Opens only this item on the official trade site, in your browser.',
  tradeOpensMore: 'Opens the search on the official trade site, in your browser.'
}
