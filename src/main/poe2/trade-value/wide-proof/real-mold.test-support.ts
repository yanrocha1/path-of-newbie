import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { siteRate } from '../price-proof/pretend-piece.test-support'

type Asked = { readonly preco: number; readonly moeda: string; readonly sanctified: boolean }
type Seen = { readonly anuncios: readonly Asked[] }
export type Mold = {
  /** What the cheapest ten ask, in times of the fair price, the cheapest first. */
  readonly crowd: readonly number[]
  /** How many of them are sanctified, from 0 to 1. */
  readonly sanctified: number
  /** What those with every weak line too ask; empty where nobody searched for them. */
  readonly dreams: readonly number[]
}

const SEEN: Readonly<Record<string, Seen>> & {
  readonly peito_variacoes: { readonly 'app exata': Seen }
} = JSON.parse(
  readFileSync(
    join(import.meta.dirname, '../../../../shared/poe2/trade/real-prices/four-pieces.json'),
    'utf8'
  )
)

const asks = ({ anuncios }: Seen): readonly number[] =>
  anuncios.map(({ preco, moeda }) => preco * siteRate(moeda)).toSorted((one, other) => one - other)

/** The third cheapest is the fair one: 25 and 18 divine, inside what the player said of the body armour
 *  (25 to 30) and of the boots (15 to 20). */
function moldOf(name: string, exact?: Seen): Mold {
  const seen = SEEN[name]
  const prices = asks(seen)
  const [, , fair] = prices
  return {
    crowd: prices.map((price) => price / fair),
    sanctified: seen.anuncios.filter((one) => one.sanctified).length / seen.anuncios.length,
    dreams: exact ? asks(exact).map((price) => price / fair) : []
  }
}

export const BODY = moldOf('Grim Mantle', SEEN.peito_variacoes['app exata'])
export const MOLDS: readonly Mold[] = [
  BODY,
  moldOf('Skull Cowl'),
  moldOf('Pain Tread'),
  moldOf('Maelström Sever')
]
