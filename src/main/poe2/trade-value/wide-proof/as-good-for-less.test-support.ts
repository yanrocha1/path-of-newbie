import {
  siteRate,
  valueOf,
  type Piece as SitePiece,
  type PretendAd
} from '../price-proof/pretend-piece.test-support'
import { isWanted } from './fair-price.test-support'
import { shapeOf } from './game-data.test-support'
import type { Piece } from './kinds.test-support'
import { topsOf } from './pieces.test-support'
import { onSite } from './wide-market.test-support'

/** Where the base gives nothing that a filter of the site counts, only the same base is as good. */
const BASE_IS_IN_NUMBERS = /^(?:armour\.(?!quiver)|weapon\.(?!wand|staff|sceptre))/
const numberOf = (piece: SitePiece, stat: string): number | null => {
  const own = piece.lines.filter(
    (line) =>
      line.stat.split('.')[1] === stat.split('.')[1] && !/^(?:implicit|rune)/.test(line.stat)
  )
  return own.length === 0 ? null : own.reduce((sum, line) => sum + Math.abs(valueOf(line) ?? 0), 0)
}

/** Each line that is for sale as good or better, every total too, and nothing against it. */
function isAsGood(ad: SitePiece, own: SitePiece, counted: ReadonlySet<string>): boolean {
  return (
    ad.category === own.category &&
    ad.name === own.name &&
    ad.rarity === own.rarity &&
    (ad.base === own.base || (BASE_IS_IN_NUMBERS.test(own.category) && own.name === undefined)) &&
    (own.corrupted || !ad.corrupted) &&
    (ad.sanctified === true) === (own.sanctified === true) &&
    ad.sockets >= own.sockets &&
    (own.rarity !== 'Normal' || ad.itemLevel >= own.itemLevel) &&
    Object.entries(own.numbers).every(([name, value]) => (ad.numbers[name] ?? 0) >= value) &&
    own.lines.every((line) => {
      if (/^(?:implicit|rune)\./.test(line.stat) || counted.has(line.stat)) {
        return true
      }
      const isMade = line.stat.startsWith('fractured.')
      return (
        (numberOf(ad, line.stat) ?? -1) >= (numberOf(own, line.stat) ?? 0) &&
        (!isMade || ad.lines.some(({ stat }) => stat === line.stat))
      )
    })
  )
}

/** What people ask at once for the same or better, the cheapest first, in exalted. */
export function askedForAsGood(piece: Piece, ads: readonly PretendAd[]): readonly number[] {
  const tops = topsOf(piece.kind)
  const own = onSite(piece)
  // What already is in the damage and in the defences of the piece.
  const counted = new Set(
    piece.affixes.flatMap(({ mod, made }) =>
      mod.lines
        .filter(
          ({ text }) =>
            /energy shield$|armour$|evasion(?: rating)?$|physical damage$|^adds # to # \w+ damage$/.test(
              shapeOf(text)
            ) && isWanted(shapeOf(text), 'none', tops)
        )
        .map(({ stat }) => `${made}.${stat}`)
    )
  )
  return ads
    .filter((ad) => ad.instant && isAsGood(ad.piece, own, counted))
    .map(({ amount, currency }) => amount * siteRate(currency))
    .toSorted((one, other) => one - other)
}
