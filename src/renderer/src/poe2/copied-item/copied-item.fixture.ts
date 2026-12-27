import type { CopiedItemCard, CopiedResult } from '../../../../shared/poe2/copied-item'
import type { CopiedWorth } from '../../../../shared/poe2/trade'

export const copiedResult = (more: Partial<CopiedResult>): CopiedResult => ({
  answer: 'better',
  why: null,
  of: null,
  place: { slot: 'Ring 1', out: 'Old Loop, Sapphire Ring', skill: null },
  alone: null,
  against: 'mine',
  wornUnknown: null,
  needs: [],
  reasons: [],
  moreWorse: 0,
  also: null,
  rewardsMayCover: false,
  endPenalty: false,
  withRunes: [],
  unsure: false,
  again: [],
  unread: null,
  missed: [],
  sale: null,
  search: null,
  ...more
})

export const copiedCard = (result: Partial<CopiedResult> | null): CopiedItemCard => ({
  id: 'item-1',
  head: { name: 'Doom Loop', base: 'Sapphire Ring', kind: 'ring', rarity: 'rare', unusable: false },
  text: 'Item Class: Rings\r\nRarity: Rare\r\nDoom Loop\r\nSapphire Ring\r\n--------\r\n+55 to maximum Life',
  missed: [],
  result: result && copiedResult(result)
})

export const copiedWorth: Extract<CopiedWorth, { is: 'range' }> = {
  is: 'range',
  total: 37,
  at: 0,
  league: 'Pretend League',
  search: {
    status: { option: 'available' },
    type: 'Sapphire Ring',
    stats: [],
    filters: { type_filters: { filters: {} } }
  },
  low: 0.7,
  high: 1.1,
  currency: 'exalted',
  trust: 'high',
  why: 'many-near',
  sellers: 9
}
