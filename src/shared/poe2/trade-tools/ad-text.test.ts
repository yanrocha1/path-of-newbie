import { expect, it } from 'vitest'
import { levelAsked } from '../copied-item/item-alone'
import { adText } from './ad-text'
import { readTradeAd } from './trade-ad'

it('writes an ad as the game copies the item, whole, and never who sells it', () => {
  const ad = readTradeAd({
    id: 'a'.repeat(64),
    listing: {
      account: { name: 'SecretSeller#1' },
      price: { amount: 5, currency: 'divine' },
      fee: 1
    },
    item: {
      name: 'Doom Loop',
      baseType: 'Sapphire Ring',
      rarity: 'Rare',
      ilvl: 75,
      requirements: [
        { name: 'Level', values: [['52', 0]] },
        { name: '[Intelligence|Int]', values: [['40', 0]] }
      ],
      sockets: [{ type: 'rune' }],
      implicitMods: ['+20% to [Resistances|Cold Resistance]'],
      explicitMods: ['+80 to maximum Life', 'One line\nand another'],
      runeMods: ['+12% to Fire Resistance'],
      corrupted: true
    }
  })!
  const text = adText(ad)
  expect(text).toBe(
    [
      'Rarity: Rare\nDoom Loop\nSapphire Ring',
      'Requires: Level 52, 40 Int',
      'Sockets: S',
      'Item Level: 75',
      '+20% to Cold Resistance (implicit)',
      '+12% to Fire Resistance (rune)',
      '+80 to maximum Life\nOne line\nand another',
      'Corrupted'
    ].join('\n--------\n')
  )
  expect(levelAsked(text)).toBe(52)
})
