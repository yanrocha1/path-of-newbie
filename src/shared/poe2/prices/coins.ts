import type { PriceCurrency } from './price-file'

/** What something is worth, said in one coin. Of a single value, both ends are the same. */
export type InCoin = {
  readonly low: number
  readonly high: number
  readonly currency: PriceCurrency
}

/** Of ads: how many ask in each. */
export type AskedIn = Readonly<Record<PriceCurrency, number>>

/** Nobody splits hairs with 1/200 × 200. */
const ONE = 1 - 1e-9

/** Below this one digit is left of the cheap end, and it says nothing beside the other. */
const LEAST_END = 0.1

/** The one rule of which coin a value is said in first: divine from one up and, below that, what most ads
 *  ask in, unless only the other gives one or more. Without ads, the largest that gives one or more. */
function mainCoin(coins: readonly InCoin[], asked: AskedIn | null): InCoin | undefined {
  const of = (currency: PriceCurrency): InCoin | undefined =>
    coins.find((one) => one.currency === currency)
  const reached = coins.filter(({ high }) => high >= ONE)
  const clear = reached.filter(({ low }) => low >= LEAST_END)
  const whole = clear.length > 0 ? clear : reached
  const divine = whole.find(({ currency }) => currency === 'divine')
  if (divine) {
    return divine
  }
  if (!asked) {
    return whole[0] ?? of('exalted') ?? coins[0]
  }
  const usual = asked.chaos > asked.exalted ? 'chaos' : 'exalted'
  return whole.find(({ currency }) => currency === usual) ?? whole[0] ?? of(usual) ?? coins[0]
}

/** The same value in each coin the app knows the rate of, the main one apart and the others from the
 *  largest coin to the smallest. `ends` is in exalted, as the rates are. */
export function inCoins(
  ends: { readonly low: number; readonly high: number },
  rates: Readonly<Record<PriceCurrency, number | null>>,
  asked: AskedIn | null = null
): (InCoin & { readonly also?: readonly InCoin[] }) | null {
  const coins = (['divine', 'chaos', 'exalted'] as const)
    .flatMap((currency) => {
      const rate = rates[currency]
      return rate !== null && rate > 0
        ? [{ low: ends.low / rate, high: ends.high / rate, currency }]
        : []
    })
    .toSorted((a, b) => a.high - b.high)
  const main = mainCoin(coins, asked)
  if (!main) {
    return null
  }
  const also = coins.filter((one) => one !== main)
  return { ...main, ...(also.length > 0 && { also }) }
}

/** The middle by proportion: as far from one end as from the other. */
export const middleOf = ({ low, high }: Pick<InCoin, 'low' | 'high'>): number =>
  Math.sqrt(low * high)
