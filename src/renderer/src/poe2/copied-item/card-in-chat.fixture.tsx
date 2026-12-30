// The card of the copied item, opened in the conversation. Measured in tests/poe2-room/card-in-chat.spec.ts.
// Every item and price here is invented.
import type { CopiedItemCard } from '../../../../shared/poe2/copied-item'
import type { CopiedWorth } from '../../../../shared/poe2/trade'
import { CARD, inApp, number, type Story } from '../playing/pretend-app.fixture-data'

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
const LINES = [
  { key: 'life', says: ['+80 de Vida máxima'], value: 80, min: 68, counted: true },
  { key: 'mana', says: ['+42 de Mana máxima'], value: 42, min: 36, counted: false },
  { key: 'cold', says: ['+25% de Resistência a Gelo'], value: 25, min: 21, counted: true },
  { key: 'fire', says: ['+35% de Resistência a Fogo'], value: 35, min: 29, counted: false }
]
const RING: CopiedItemCard = {
  ...CARD,
  text: `${CARD.text}\r\n--------\r\n+80 to maximum Life\r\n+35% to Fire Resistance`,
  asksWorth: true,
  worth
}
const ADJUSTED: CopiedItemCard = {
  ...RING,
  adjusted: {
    found: {
      worth: { ...worth, low: 5, high: 7 },
      chose: [
        { key: 'life', says: ['+80 de Vida máxima'], min: 68 },
        { key: 'cold', says: ['+25% de Resistência a Gelo'], min: 21 }
      ]
    }
  }
}
const HELMET: CopiedItemCard = {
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
const BARE: CopiedItemCard = { ...CARD, id: 'chat-bare' }
const SELL: CopiedItemCard = {
  ...RING,
  id: 'chat-sell',
  result: CARD.result && {
    ...CARD.result,
    answer: 'not-better',
    reasons: [number('fire', 50, 22), number('life', 667, 612)],
    sale: { answer: 'check-price', why: 'many-wanted' }
  }
}
const opened = (card: CopiedItemCard, more: Partial<Story> = {}) =>
  inApp({
    tab: 'build',
    chatting: true,
    isNew: true,
    card,
    lines: LINES,
    click: '.copied-row',
    ...more
  })

export const ring = opened(RING)
export const adjusted = opened(ADJUSTED)
export const adjustedLarge = opened(ADJUSTED, { textSize: 'larger' })
export const adjustedEnglish = opened(ADJUSTED, { language: 'en' })
export const lines = opened(RING, { walk: ['Ajustar a busca'] })
export const linesLarge = opened(RING, { walk: ['Ajustar a busca'], textSize: 'larger' })
export const defence = opened(HELMET)
export const defenceEnglish = opened(HELMET, { language: 'en' })
export const noValue = opened(BARE)
export const sell = opened(SELL)
