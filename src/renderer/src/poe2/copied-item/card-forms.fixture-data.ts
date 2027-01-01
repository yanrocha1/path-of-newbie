// The items every form of the copied card is looked at with: a ring, a piece of defence that is worth
// "from so much up", a unique with a long name. Every item and price is invented.
import type { CopiedItemCard } from '../../../../shared/poe2/copied-item'
import type { CopiedWorth } from '../../../../shared/poe2/trade'
import { CARD, number } from '../playing/pretend-app.fixture-data'

const worth: Extract<CopiedWorth, { is: 'range' }> = {
  is: 'range',
  total: 37,
  sellers: 7,
  at: new Date().setHours(14, 32),
  league: 'Pretend League',
  search: {
    status: { option: 'securable' },
    stats: [],
    filters: { type_filters: { filters: {} } }
  },
  low: 2,
  high: 3,
  currency: 'divine',
  trust: 'medium',
  why: 'some-spread'
}
export const LINES = [
  { key: 'life', says: ['+80 de Vida máxima'], value: 80, min: 68, counted: true },
  { key: 'mana', says: ['+42 de Mana máxima'], value: 42, min: 36, counted: false },
  { key: 'cold', says: ['+25% à resistência a dano de frio'], value: 25, min: 21, counted: true },
  { key: 'fire', says: ['+35% à resistência a dano de fogo'], value: 35, min: 29, counted: false }
]
export const RING: CopiedItemCard = {
  ...CARD,
  text: `${CARD.text}\r\n--------\r\n+80 to maximum Life\r\n+35% to Fire Resistance`,
  asksWorth: true,
  worth
}
export const ADJUSTED: CopiedItemCard = {
  ...RING,
  adjusted: {
    found: {
      worth: { ...worth, low: 5, high: 7 },
      chose: [
        { key: 'life', says: ['+80 de Vida máxima'], min: 68 },
        { key: 'cold', says: ['+25% à resistência a dano de frio'], min: 21 }
      ],
      total: 20,
      ads: []
    }
  }
}
export const HELMET: CopiedItemCard = {
  ...CARD,
  id: 'chat-helmet',
  head: {
    name: 'Pretend Cowl of the Long Winter Night',
    base: 'Runeforged Ancestral Tiara',
    kind: 'helmet',
    rarity: 'rare',
    unusable: false
  },
  text: 'Item Class: Helmets\nRarity: Rare\nPretend Cowl of the Long Winter Night\nRuneforged Ancestral Tiara\n--------\nQuality: +20% (augmented)\nEnergy Shield: 480 (augmented)\n--------\nItem Level: 82\n--------\n+62 to maximum Energy Shield\n91% increased Energy Shield',
  asksWorth: true,
  worth: {
    ...worth,
    low: 5,
    high: 5,
    currency: 'chaos',
    trust: 'low',
    why: 'near-best',
    atLeast: true
  },
  result: CARD.result && {
    ...CARD.result,
    answer: 'not-better',
    reasons: [number('shield', 487, 410), number('life', 1420, 1351), number('fire', 75, 58)]
  }
}
export const BARE: CopiedItemCard = { ...CARD, id: 'chat-bare' }
export const SELL: CopiedItemCard = {
  ...RING,
  id: 'chat-sell',
  result: CARD.result && {
    ...CARD.result,
    answer: 'not-better',
    reasons: [number('fire', 50, 22), number('life', 667, 612)],
    sale: { answer: 'check-price', why: 'many-wanted' }
  }
}
/** A unique with the longest kind of name, and only the average of all with it. */
export const UNIQUE: CopiedItemCard = {
  ...CARD,
  id: 'chat-unique',
  head: {
    name: "Pretender's Unconquered Winter Mantle",
    base: 'Runeforged Ancestral Tiara',
    kind: 'helmet',
    rarity: 'unique',
    unusable: false
  },
  text: "Item Class: Helmets\nRarity: Unique\nPretender's Unconquered Winter Mantle\nRuneforged Ancestral Tiara",
  price: {
    is: 'price',
    amount: 3.4,
    currency: 'divine',
    uncertain: false,
    at: new Date().setHours(14, 32),
    league: 'Pretend League'
  },
  result: CARD.result && {
    ...CARD.result,
    answer: 'not-better',
    reasons: [number('shield', 487, 410), number('life', 1420, 1351)],
    sale: { answer: 'check-price', why: 'unique' }
  }
}
