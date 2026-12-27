import { expect, it } from 'vitest'
import { itemFromText } from './item-from-text'

it('reads each line of a copied piece under where it is from', () => {
  const text = [
    'Item Class: Body Armours',
    'Rarity: Rare',
    'Invented Shroud',
    'Vile Robe',
    '--------',
    'Quality: +20% (augmented)',
    'Energy Shield: 1,217 (augmented)',
    '--------',
    'Sockets: S S ',
    '--------',
    'Item Level: 78',
    '--------',
    '+12% to Fire Resistance (rune)',
    '--------',
    '+20 to Spirit (implicit)',
    '--------',
    '+76 to maximum Life',
    '+31% to Lightning Resistance'
  ].join('\r\n')
  expect(itemFromText('Body Armour', text)).toMatchObject({
    id: 'Body Armour',
    name: 'Invented Shroud',
    base: 'Vile Robe',
    rarity: 'RARE',
    itemLevel: 78,
    quality: 20,
    header: { energyShield: 1217, sockets: 2 },
    runeLines: ['+12% to Fire Resistance'],
    implicitLines: ['+20 to Spirit'],
    explicitLines: ['+76 to maximum Life', '+31% to Lightning Resistance']
  })
})
