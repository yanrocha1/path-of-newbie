import { describe, expect, it } from 'vitest'
import { affixSets, type AffixOption } from './affix-sets'
import { piecePairs, piecesNear, priceOf, type PieceOption } from './piece-sets'

const piece = (candidate: number, slot: string, price: number): PieceOption => ({
  candidate,
  slot,
  price,
  raw: `piece ${candidate}`
})

describe('sets of pasted pieces', () => {
  const ring = piece(0, 'Ring 1', 6)
  const sameRing = piece(0, 'Ring 2', 6)
  const belt = piece(1, 'Belt', 5)
  const otherRing = piece(2, 'Ring 1', 4)
  const all = [ring, sameRing, belt, otherRing]

  it('never spends over the budget', () => {
    const sets = [...piecesNear(all, [ring], 10), ...piecePairs(all, 10)]
    expect(sets.length).toBeGreaterThan(0)
    expect(sets.every((set) => priceOf(set) <= 10)).toBe(true)
    expect(piecesNear(all, [ring], 10)).not.toContainEqual([ring, belt])
  })

  it('wears each piece once and one piece in each place', () => {
    const sets = [...piecesNear(all, [ring, belt], 100), ...piecePairs(all, 100)]
    for (const set of sets) {
      expect(new Set(set.map(({ slot }) => slot)).size).toBe(set.length)
      expect(new Set(set.map(({ candidate }) => candidate)).size).toBe(set.length)
    }
    expect(piecesNear(all, [ring, belt], 100)).toContainEqual([belt, sameRing])
  })
})

describe('affixSets', () => {
  const mod = (
    group: string,
    affix: AffixOption['affix'],
    delta: AffixOption['delta']
  ): AffixOption => ({ group, affix, delta })
  const model = {
    before: { hits: 100, damage: 100, toughness: 100, '=FireResist': 40 },
    floors: { '=FireResist': 74 },
    minion: true
  }

  it('keeps the game limits and pays for what the old piece gave', () => {
    const options = [
      mod('A', 'suffix', { hits: 10 }),
      mod('B', 'suffix', { hits: 9 }),
      mod('C', 'suffix', { hits: 8 }),
      mod('D', 'prefix', { hits: 7 }),
      mod('D', 'prefix', { hits: 6 }),
      mod('Fire', 'suffix', { '=FireResist': 35 })
    ]
    const [best] = affixSets(model, options, { goal: 'damage', keep: 3, margins: {} })
    expect(best).toEqual([0, 1, 3, 5])
  })
})
