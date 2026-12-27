import { expect, it } from 'vitest'
import { paidFor } from './paid-for'
import type { ShoppingList } from './shopping-list'

const AD =
  'Rarity: Rare\nPretend Grip\nSapphire Ring\n--------\nRequires: Level 40\n--------\nItem Level: 80\n--------\n+30% to Cold Resistance (implicit)\n--------\n+90 to maximum Life\nAdds 10 to 14 Physical Damage to Attacks (fractured)'
const copied = (life: string): string =>
  `Item Class: Rings\nRarity: Rare\nPretend Grip\nSapphire Ring\n--------\nRequires: Level 40\n--------\nItem Level: 80\n--------\n+30(20-30)% to Cold Resistance (implicit)\n--------\nAdds 10(8-12) to 14(13-18) Physical Damage to Attacks (fractured)\n+${life} to maximum Life\n--------\nNote: ~b/o 5 divine`

const list = (status: string, paid: number) =>
  ({
    currency: 'exalted',
    pieces: [{ status, paid, offer: { text: AD, amount: 2, currency: 'chaos', cost: 28 } }]
  }) as unknown as ShoppingList

it('knows the very item the person bought by its lines, and what they said they paid', () => {
  expect(paidFor(list('bought', 28), copied('90(85-99)'))).toEqual({ amount: 2, currency: 'chaos' })
  expect(paidFor(list('bought', 25), copied('90'))).toEqual({ amount: 25, currency: 'exalted' })
  // Another one like it, or one they only have the link of.
  expect(paidFor(list('bought', 28), copied('91'))).toBeNull()
  expect(paidFor(list('waiting', 0), copied('90'))).toBeNull()
})
