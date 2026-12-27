/** The one place that says where our file of prices is. With null the app asks nobody
 *  and shows no price. Only our own file goes here, never the site the prices come from nor the trade
 *  site. */
export const PRICES_FILE_URL: string | null =
  'https://gist.githubusercontent.com/yanrocha1/f0df52e817b6e9e45f4b87a85f3ca281/raw/unicos.json'

export const PRICE_CURRENCIES = ['chaos', 'exalted', 'divine'] as const
export type PriceCurrency = (typeof PRICE_CURRENCIES)[number]

export type ListedPrice = {
  readonly value: number
  readonly currency: PriceCurrency
  /** Few of them are for sale. */
  readonly uncertain: boolean
}

export type PriceList = {
  readonly league: string
  /** When they were read, in ms. */
  readonly at: number
  /** What one of each is worth, in exalted. Null when the file does not say. */
  readonly rates: Readonly<Record<PriceCurrency, number>> | null
  /** By `priceKey`. */
  readonly prices: Readonly<Record<string, ListedPrice>>
  /** What comes in piles, as currency, runes and gems. Absent when the file has none of it. */
  readonly stacks?: StackPrices
}

export type StackPrices = {
  /** When they were read, in ms: not always with the uniques. */
  readonly at: number
  readonly currency: PriceCurrency
  /** One of each, by its English name. */
  readonly prices: Readonly<Record<string, number>>
}

/** The same unique on another base is another item, with another price. */
export const priceKey = (name: string, base: string): string => `${name}\n${base}`

const FORMAT = 1
const MOST_ITEMS = 3000
const LONGEST_NAME = 80
/** Between the largest and the smallest coin; more was never seen. */
const MOST_APART = 1_000_000
const LONGEST_LEAGUE = 80

const record = (raw: unknown): Record<string, unknown> =>
  typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {}
const name = (raw: unknown, longest: number): string | null =>
  typeof raw === 'string' && raw.length > 0 && raw.length <= longest ? raw : null
const amount = (raw: unknown): number | null =>
  typeof raw === 'number' && Number.isFinite(raw) && raw > 0 ? raw : null
const currencyOf = (raw: unknown): PriceCurrency | null =>
  PRICE_CURRENCIES.find((one) => one === raw) ?? null

function readRates(raw: unknown): PriceList['rates'] {
  const from = record(raw)
  const [chaos, exalted, divine] = PRICE_CURRENCIES.map((one) => amount(from[one]))
  if (!chaos || !exalted || !divine) {
    return null
  }
  const [least, most] = [Math.min(chaos, exalted), Math.max(chaos, exalted)]
  // A mistake of the file: with it, every value in the other coins would be wrong.
  return divine > most && divine <= least * MOST_APART ? { chaos, exalted, divine } : null
}

/** Version 0.4.1 reads the same file and skips this part, so it may never change the rest. */
function readStacks(raw: unknown): StackPrices | null {
  const { coletadoEm, moeda, precos } = record(raw)
  const at = typeof coletadoEm === 'string' ? Date.parse(coletadoEm) : Number.NaN
  const currency = currencyOf(moeda)
  const listed = Object.entries(record(precos))
  if (!Number.isFinite(at) || !currency || listed.length > MOST_ITEMS) {
    return null
  }
  const prices = listed.filter(([one, value]) => name(one, LONGEST_NAME) && amount(value))
  return prices.length > 0
    ? { at, currency, prices: Object.fromEntries(prices) as Record<string, number> }
    : null
}

/** Our published file, taken as words of a stranger. Null when it is not what the app expects; one bad
 *  item is only left out. */
export function readPriceFile(text: string): PriceList | null {
  let file: Record<string, unknown>
  try {
    file = record(JSON.parse(text))
  } catch {
    return null
  }
  const league = name(file.liga, LONGEST_LEAGUE)
  const at = typeof file.coletadoEm === 'string' ? Date.parse(file.coletadoEm) : Number.NaN
  const { itens: items } = file
  if (
    file.formato !== FORMAT ||
    !league ||
    !Number.isFinite(at) ||
    !Array.isArray(items) ||
    items.length > MOST_ITEMS
  ) {
    return null
  }
  const prices = new Map<string, ListedPrice>()
  for (const raw of items) {
    const item = record(raw)
    const [unique, base] = [name(item.nome, LONGEST_NAME), name(item.base, LONGEST_NAME)]
    const [value, currency] = [amount(item.valor), currencyOf(item.moeda)]
    if (unique && base && value && currency) {
      prices.set(priceKey(unique, base), { value, currency, uncertain: item.incerto === true })
    }
  }
  const stacks = readStacks(file.empilhaveis)
  return {
    league,
    at,
    rates: readRates(file.cambio),
    prices: Object.fromEntries(prices),
    ...(stacks && { stacks })
  }
}
