// The person chooses which lines count for the price. Every item and price here is invented.
import type { CopiedAdjusted, CopiedItemCard } from '../../../../shared/poe2/copied-item'
import type { AdjustedAd, AdjustLine, CopiedWorth, TradeQuery } from '../../../../shared/poe2/trade'
import { CARD, inApp } from '../playing/pretend-app.fixture-data'

const search: TradeQuery = {
  status: { option: 'securable' },
  type: 'Sapphire Ring',
  stats: [],
  filters: { type_filters: { filters: {} } }
}
const range = (low: number, high: number): Extract<CopiedWorth, { is: 'range' }> => ({
  is: 'range',
  total: 37,
  at: new Date().setHours(14, 32),
  league: 'Pretend League',
  search,
  low,
  high,
  currency: 'divine',
  trust: 'medium',
  why: 'some-spread',
  sellers: 7
})
const RING: CopiedItemCard = {
  ...CARD,
  text: `${CARD.text}\r\n--------\r\n+80 to maximum Life\r\n+35% to Fire Resistance`,
  asksWorth: true,
  worth: range(2, 3)
}
const line = (
  key: string,
  says: string,
  value: number,
  min: number,
  more: Partial<AdjustLine> = {}
): AdjustLine => ({ key, says: [says], value, min, counted: true, ...more })

const cannot = (says: string, isUnread = true): AdjustLine => ({
  key: says,
  says: [says],
  value: null,
  min: null,
  counted: false,
  cannot: true,
  ...(isUnread && { isUnread })
})
const RING_PT: readonly AdjustLine[] = [
  {
    ...line('res', '+35% à resistência a dano de fogo', 60, 51),
    number: 'resistance',
    says: ['+35% à resistência a dano de fogo', '+25% à resistência a dano de frio']
  },
  line('life', '+80 de Vida máxima', 80, 68),
  line('fire', '+35% à resistência a dano de fogo', 35, 29, {
    counted: false,
    within: 'resistance'
  }),
  line('cold', '+25% à resistência a dano de frio', 25, 21, {
    counted: false,
    within: 'resistance'
  }),
  line('mana', 'Regeneração de Mana aumentada em 8%', 8, 7, { counted: false })
]
const UNREAD_PT = [...RING_PT, cannot('Uma linha inventada que o app não conhece')]
const RING_EN: readonly AdjustLine[] = [
  {
    ...line('res', '+35% to Fire Resistance', 60, 51),
    number: 'resistance',
    says: ['+35% to Fire Resistance', '+25% to Cold Resistance']
  },
  line('life', '+80 to maximum Life', 80, 68),
  line('fire', '+35% to Fire Resistance', 35, 29, { counted: false, within: 'resistance' }),
  line('cold', '+25% to Cold Resistance', 25, 21, { counted: false, within: 'resistance' }),
  line('mana', '8% increased Mana Regeneration Rate', 8, 7, { counted: false }),
  cannot('An invented line the app does not know')
]
const BOW: readonly AdjustLine[] = [
  { ...line('pdps', '', 235.2, 225), number: 'pdps', says: ['Dano Físico aumentado em 120%'] },
  line('phys', 'Dano Físico aumentado em 120%', 120, 102, { counted: false, within: 'pdps' }),
  line('flat', 'Adiciona de 20 a 34 de Dano Físico', 27, 22, {
    counted: false,
    within: 'pdps',
    isMiddle: true
  }),
  line('speed', 'Velocidade de Ataque aumentada em 15%', 15, 12),
  line('level', '+3 ao Nível de Todas as Habilidades de Projétil', 3, 3)
]
const WAYSTONE: readonly AdjustLine[] = [
  { ...line('map_revives', '', 3, 2, { counted: false }), number: 'map_revives', says: [] },
  { ...line('map_bonus', '', 45, 43), number: 'map_bonus', says: [] },
  line('quantity', 'Quantidade de Itens encontrados no Mapa aumentada em 25%', 25, 21),
  {
    ...line('curse', 'Jogadores estão Amaldiçoados com Enfraquecer', 0, 0, { counted: false }),
    value: null,
    min: null
  }
]
const ADS: readonly AdjustedAd[] = [5, 5, 6, 7, 7, 8, 9, 10, 12, 15].map((amount, at) => ({
  amount,
  currency: 'divine',
  listedAt: Date.now() - (at + 1) * 47 * 60_000,
  itemLevel: 82 - at,
  has: { life: 80 + ((at * 7) % 23) - 6, mana: at === 3 ? null : 8 + (at % 3) },
  isWhole: false,
  more: []
}))
const found = (worth: Extract<CopiedWorth, { is: 'range' }>): CopiedAdjusted => ({
  found: {
    worth,
    total: 37,
    ads: ADS,
    chose: [
      { key: 'life', says: ['+80 de Vida máxima'], min: 68 },
      { key: 'mana', says: ['Regeneração de Mana aumentada em 8%'], min: 7 }
    ]
  }
})
const FOUND = found(range(5, 7))
const open = (
  card: CopiedItemCard,
  lines: readonly AdjustLine[],
  language: 'pt' | 'en' = 'pt',
  isOpen = true
) =>
  inApp({
    tab: 'build',
    chatting: true,
    isNew: true,
    language,
    card,
    lines,
    click: '.copied-row',
    walk: isOpen ? [language === 'pt' ? 'Ajustar a busca' : 'Adjust the search'] : []
  })

export const closed = open(RING, RING_PT, 'pt', false)
export const lines = open(RING, RING_PT)
export const linesEnglish = open(
  { ...RING, worth: { ...range(2, 3), atLeast: true, trust: 'low', why: 'unknown-mod' } },
  RING_EN,
  'en'
)
export const unread = open(
  { ...RING, worth: { ...range(2, 3), atLeast: true, trust: 'low', why: 'unknown-mod' } },
  UNREAD_PT
)
export const adjusted = open({ ...RING, adjusted: FOUND }, RING_PT, 'pt', false)
export const adjustedFolded = inApp({
  tab: 'build',
  chatting: true,
  isNew: true,
  card: { ...RING, adjusted: FOUND }
})
export const adjustedEnglish = open({ ...RING, adjusted: FOUND }, RING_EN, 'en', false)
export const adjustedOpen = open({ ...RING, adjusted: FOUND }, RING_PT)
const later = (minutes: number): number => Date.now() + minutes * 60_000
export const queued = open(
  { ...RING, adjusted: { now: { is: 'queued', until: later(0.3) } } },
  RING_PT
)
export const wait = open(
  { ...RING, adjusted: { ...FOUND, now: { is: 'wait', until: later(4) } } },
  RING_PT
)
export const bow = open(
  {
    ...RING,
    head: {
      name: 'Fate Song',
      base: 'Warmonger Bow',
      kind: 'bow',
      rarity: 'rare',
      unusable: false
    }
  },
  BOW
)
export const waystone = open(
  {
    ...RING,
    head: { name: 'Waystone (Tier 15)', base: null, kind: null, rarity: 'rare', unusable: false },
    result: null
  },
  WAYSTONE
)

const BETTER: CopiedAdjusted = {
  found: {
    worth: range(9, 12),
    total: 4,
    ads: ADS.slice(0, 4),
    chose: [{ key: 'life', says: ['+80 de Vida máxima'], min: 120, isAbove: true }]
  }
}
export const better = open({ ...RING, adjusted: BETTER }, RING_PT, 'pt', false)
export const betterFolded = inApp({
  tab: 'build',
  chatting: true,
  isNew: true,
  card: { ...RING, adjusted: BETTER }
})
export const tooBig = open(RING, [line('life', '+80 de Vida máxima', 80, 9_999_999)])
