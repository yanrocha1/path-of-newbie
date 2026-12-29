import { familiesFor, type Affix, type Piece } from './kinds.test-support'
import { priceOf } from './pieces.test-support'

/** Another of the same family; null when there is none that much better or worse. */
export function tierMoved(piece: Piece, at: number, by: number): Piece | null {
  const one = piece.affixes[at]
  const mods = familiesFor(piece).get(`${one.mod.type} ${one.mod.family}`)
  const now = mods?.indexOf(one.mod) ?? -1
  const mod = now === -1 ? undefined : mods?.[now + by]
  return mod
    ? {
        ...piece,
        affixes: piece.affixes.map((own, index): Affix =>
          index === at ? { ...own, mod, tier: now + by + 1 } : own
        )
      }
    : null
}
export const without = (piece: Piece, at: number): Piece => ({
  ...piece,
  affixes: piece.affixes.toSpliced(at, 1)
})
export const rolledAt = (piece: Piece, at: number, roll: number): Piece => ({
  ...piece,
  affixes: piece.affixes.map((own, index) => (index === at ? { ...own, at: roll } : own))
})
/** What each line adds to the price, the most first. */
export const byWorth = (piece: Piece): readonly number[] => {
  const whole = priceOf(piece)
  return piece.affixes
    .map((_, at) => ({ at, adds: whole - priceOf(without(piece, at)) }))
    .toSorted((one, other) => other.adds - one.adds)
    .map(({ at }) => at)
}
