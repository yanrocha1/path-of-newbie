import { expect, it } from 'vitest'
import { NOW } from './price-proof/goods-market.test-support'
import { RATES, type PretendAd } from './price-proof/pretend-piece.test-support'
import { STAT_LIST } from './price-proof/trade-stat-texts.test-support'
import { copied } from './wide-proof/ask-app.test-support'
import { shapeOf } from './wide-proof/game-data.test-support'

/** Every item and every ad here is invented. */
const idOf = (text: string): string =>
  STAT_LIST.find(([id, said]) => id.startsWith('explicit.') && shapeOf(said) === shapeOf(text))![0]
let sellers = 0
const sells = (chaos: number, ...lines: readonly string[]): PretendAd => ({
  piece: {
    category: 'accessory.amulet',
    base: 'Stellar Amulet',
    rarity: 'Rare',
    itemLevel: 82,
    level: 60,
    sockets: 0,
    quality: 0,
    corrupted: false,
    lines: lines.map((text) => ({ stat: idOf(text), text })),
    numbers: {}
  },
  amount: chaos,
  currency: 'chaos',
  instant: true,
  seller: `Pretend#${(sellers += 1)}`,
  listedAt: NOW - 3_600_000,
  standsFor: 1
})
const textOf = (lines: readonly string[]): string =>
  [
    'Item Class: Amulets\nRarity: Rare\nPretend Whisper\nStellar Amulet',
    'Item Level: 82',
    lines.join('\n')
  ].join('\n--------\n')
async function lowOf(lines: readonly string[], ads: readonly PretendAd[]): Promise<number> {
  const { worth } = await copied(textOf(lines), ads)
  return worth?.is === 'range' ? (worth.low * RATES[worth.currency]!) / RATES.chaos! : Infinity
}
const ofRareAlone = (rare: string, chaos: number): readonly PretendAd[] =>
  Array.from({ length: 10 }, () => sells(chaos, rare, '+12 to Strength', '+20 to maximum Mana'))

it.each([
  ['+1 to Level of all Skills', '+3 to Level of all Spell Skills', 250, 6],
  ['+3 to Level of all Minion Skills', '+48 to Spirit', 60, 5]
])(
  'the only equal of %s with %s is not brought down by those without the second',
  async (rare, beside, asks, poor) => {
    expect(
      await lowOf([rare, beside], [sells(asks, rare, beside), ...ofRareAlone(rare, poor)])
    ).toBeGreaterThanOrEqual(asks)
  }
)

it('nor, with no equal, do they stand for those a little weaker in the second', async () => {
  const rare = '+3 to Level of all Spell Skills'
  const low = await lowOf(
    [rare, '+48 to Spirit'],
    [
      ...[45, 46, 47, 48, 49].map((asks) => sells(asks, rare, '+40 to Spirit')),
      ...ofRareAlone(rare, 8)
    ]
  )
  expect(low).toBeGreaterThanOrEqual(45)
})
