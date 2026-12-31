import type { CopiedItemCard, LastValue } from '../copied-item'
import { inExalted, middleOf, type InCoin, type Prices } from '../prices'
import { CURRENT_TRADE_LEAGUE } from '../trade'
import type { GlanceSnapshot } from './glance'
import type { PanelNext, PanelRates } from './panel'

/** The value the person reads, of one alone; nothing of an item without one. */
function valueOf({ price, worth }: LastValue['card']): readonly InCoin[] {
  if (worth) {
    return [worth, ...(worth.also ?? [])]
  }
  if (price?.is !== 'price' || price.amount === null) {
    return []
  }
  const { amount, currency, also = [] } = price
  return [{ low: amount, high: amount, currency }, ...also]
}

/** Only to put one above another. Null without a value or the rate of its coin. */
function worthInExalted(card: LastValue['card'], prices: Prices): number | null {
  const coins = valueOf(card)
  const own = coins.find(({ currency }) => currency === 'exalted')
  if (own) {
    return middleOf(own)
  }
  const [main] = coins
  const rate = main ? inExalted(prices, main.currency) : null
  return main && rate !== null ? middleOf(main) * rate : null
}

const hasValue = ({ card, league }: LastValue): boolean =>
  league === CURRENT_TRADE_LEAGUE && valueOf(card).length > 0

/** The item copied last and the ones before it with a value, the dearest first. Nothing is added up. */
export function itemsToShow(
  copied: CopiedItemCard | null,
  values: readonly LastValue[],
  prices: Prices
): {
  last: { card: LastValue['card'] | CopiedItemCard; at: number | null } | null
  before: LastValue[]
  /** False without the rate of some coin: then they come as they were copied. */
  isDearestFirst: boolean
} {
  const valued = values.filter(hasValue)
  const [latest] = valued
  const last = copied
    ? { card: copied, at: valued.find(({ card }) => card.id === copied.id)?.at ?? null }
    : (latest ?? null)
  const before = valued
    .filter(({ card }) => card.id !== last?.card.id)
    .map((one) => ({ one, worth: worthInExalted(one.card, prices) }))
  const isDearestFirst = before.every(({ worth }) => worth !== null)
  return {
    last: last && { card: last.card, at: last.at },
    before: (isDearestFirst
      ? before.toSorted((a, b) => (b.worth ?? 0) - (a.worth ?? 0))
      : before
    ).map(({ one }) => one),
    isDearestFirst
  }
}

export function ratesToShow(prices: Prices): PanelRates | null {
  const [divine, chaos] = [inExalted(prices, 'divine'), inExalted(prices, 'chaos')]
  return prices.is === 'ready' && divine !== null && chaos !== null
    ? { divine, chaos, at: prices.at }
    : null
}

export function nextToShow(snapshot: GlanceSnapshot | null): PanelNext {
  if (!snapshot) {
    return { is: 'waiting' }
  }
  const { playing } = snapshot
  if (!playing?.tree || playing.example) {
    return { is: 'no-build' }
  }
  const { next, tree } = playing
  if (!next) {
    const isToAsk = tree.estimated && tree.ahead.length === 0
    return { is: isToAsk ? (tree.unseen ? 'who' : 'how-many') : 'all-taken' }
  }
  return {
    is: 'point',
    name: next.name,
    line: tree.doubt ?? next.stats[0] ?? null,
    isDoubt: tree.doubt !== null,
    ...(next.sets && { sets: next.sets })
  }
}
