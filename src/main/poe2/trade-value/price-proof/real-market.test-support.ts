import recorded from '../../../../shared/poe2/trade/real-prices/four-pieces.json'
import { NOW } from './goods-market.test-support'
import type { Piece, PretendAd } from './pretend-piece.test-support'
import { weaponLineId } from './trade-stat-texts.test-support'

type Ad = {
  readonly preco: number
  readonly moeda: string
  readonly data: string
  readonly base: string
  readonly es20: number | null
  readonly encaixes: number
  readonly sanctified: boolean
  readonly qualidade: number
  readonly linhas: readonly string[]
}
type Search = { readonly total: number; readonly anuncios: readonly Ad[] }

const CHEST: readonly Search[] = [
  recorded['Grim Mantle'],
  ...Object.values(recorded.peito_variacoes)
]
/** What the four real pieces were bought for, and what the player says they are worth, in divine. */
export const REAL_PIECES = [
  { name: 'Grim Mantle', category: 'armour.chest', from: 22, to: 32, searches: CHEST },
  { name: 'Pain Tread', category: 'armour.boots', from: 12, to: 20 },
  { name: 'Skull Cowl', category: 'armour.helmet', from: 10, to: 16 },
  { name: 'Maelström Sever', category: 'weapon.dagger', from: 5, to: 8 }
].map(({ searches, ...one }) => {
  const piece = recorded[one.name as 'Grim Mantle']
  return { ...one, text: piece.texto, searches: searches ?? [piece as Search] }
})
export type RealPiece = (typeof REAL_PIECES)[number]

/** All of them had what the app asked for, and the site does not say how much damage each does. */
/** When the ads were read. */
export const READ_AT = Date.parse('2026-12-29T20:00Z')

const DAGGER_DAMAGE = { dps: 424, pdps: 216 }
const ITS_RUNES = /^\d+% increased Armour, Evasion and Energy Shield$|^Bonded:/

const pieceOf = (category: string, ad: Ad): Piece => ({
  category,
  base: ad.base,
  rarity: 'Rare',
  itemLevel: 81,
  level: 65,
  sockets: ad.encaixes,
  quality: ad.qualidade,
  corrupted: false,
  ...(ad.sanctified && { sanctified: true }),
  lines: ad.linhas.flatMap((text) => {
    const stat = ITS_RUNES.test(text) ? undefined : weaponLineId(text)
    return stat ? [{ stat, text }] : []
  }),
  numbers: ad.es20 === null ? DAGGER_DAMAGE : { es: ad.es20 }
})

/** Every ad that any of its searches brought, once. Those nobody read are only counted, and dearer. */
export function realMarket({ category, searches }: RealPiece, at = NOW): readonly PretendAd[] {
  const seen = new Map(
    searches.flatMap(({ anuncios }) => anuncios.map((ad) => [JSON.stringify(ad), ad] as const))
  )
  const [widest] = searches
  const last = widest!.anuncios.at(-1)!
  const own = [...seen.values()].map((ad, index): PretendAd => ({
    piece: pieceOf(category, ad),
    amount: ad.preco,
    currency: ad.moeda,
    instant: true,
    seller: `Pretend#${index}`,
    listedAt: at - (READ_AT - Date.parse(`${ad.data}Z`)),
    standsFor: 1
  }))
  return [
    ...own,
    {
      ...own[0]!,
      piece: pieceOf(category, last),
      amount: last.preco * 1.5,
      seller: 'Pretend#others',
      standsFor: Math.max(1, widest!.total - own.length)
    }
  ]
}

const MADE = ['Implicit', 'Fractured', 'Crafted', 'Desecrated']
/** The same piece copied without the details: the game says at the end of a line how it was made. */
export function simply(text: string): string {
  let made = ''
  return text
    .split(/\r?\n/)
    .flatMap((line) => {
      if (line.startsWith('{') || line.startsWith('--')) {
        const kind = MADE.find((one) => line.startsWith(`{ ${one} `))
        made = kind ? ` (${kind.toLowerCase()})` : ''
        return line.startsWith('{') ? [] : [line]
      }
      const isMod = made !== '' && !line.startsWith('Grants Skill')
      return [
        `${line.replaceAll(/\([\d.]+-[\d.]+\)/g, '').replace(' — Unscalable Value', '')}${isMod ? made : ''}`
      ]
    })
    .join('\n')
}
