// An item nobody has and what is for sale like it, to show in the settings how each version looks over
// the game. The proof pages use the same one.
import type {
  AdjustedFound,
  CopiedItemCard,
  CopiedResult,
  ForSale
} from '../../../../shared/poe2/copied-item'
import {
  CURRENT_TRADE_LEAGUE,
  rangeWith,
  type AdjustedAd,
  type AdjustLine
} from '../../../../shared/poe2/trade'

const MINUTE = 60_000
type Said = { readonly pt: string; readonly en: string }
const line = (key: string, says: Said, value: number | null, more: Partial<AdjustLine> = {}) => ({
  key,
  says,
  value,
  more
})
const LINES = [
  line('resistance', { pt: '', en: '' }, 72, { number: 'resistance' }),
  line('life', { pt: '+93 de Vida máxima', en: '+93 to maximum Life' }, 93),
  line('fire', { pt: '+38% à Resistência a Fogo', en: '+38% to Fire Resistance' }, 38, {
    within: 'resistance'
  }),
  line('cold', { pt: '+34% à Resistência a Gelo', en: '+34% to Cold Resistance' }, 34, {
    within: 'resistance'
  }),
  line(
    'flat',
    {
      pt: 'Adiciona 11 a 19 de Dano Físico a Ataques',
      en: 'Adds 11 to 19 Physical Damage to Attacks'
    },
    15,
    { isMiddle: true }
  ),
  line('dexterity', { pt: '+27 de Destreza', en: '+27 to Dexterity' }, 27),
  line(
    'mana',
    { pt: 'Regeneração de Mana aumentada em 12%', en: '12% increased Mana Regeneration Rate' },
    12
  ),
  line(
    'cannot',
    {
      pt: 'Uma linha inventada que o app não conhece',
      en: 'An invented line the app does not know'
    },
    null,
    { cannot: true, isUnread: true }
  )
]
export const linesIn = (language: 'pt' | 'en'): readonly AdjustLine[] =>
  LINES.map(({ key, says, value, more }) => ({
    key,
    says: says.pt ? [says[language]] : [],
    value,
    min: value,
    counted: KEYS.includes(key),
    ...more
  }))

const HAS = [
  [93, 38, 34, 15, 27, 12],
  [101, 38, 36, 16, 29, 14],
  [95, 41, 34, 15, 31, 12],
  [93, 40, 39, 17.5, 27, 18],
  [108, 38, 35, 15, 30, 13],
  [97, 44, 34, 18, 28, 21],
  [99, 39, 41, 15.5, 33, 12],
  [104, 42, 37, 16, 27, 16],
  [112, 38, 40, 19, 35, 15],
  [118, 45, 42, 18.5, 32, 24]
]
export const KEYS = ['life', 'fire', 'cold', 'flat', 'dexterity', 'mana']
const PRICES = [4, 4, 5, 5, 6, 7, 8, 10, 12, 20]
export const ads = (keys: readonly string[], less = 0): readonly AdjustedAd[] =>
  PRICES.map((amount, at) => ({
    amount: amount - (less > 0 ? 1 : 0),
    currency: 'divine',
    listedAt: Date.now() - [3, 41, 95, 260, 340, 700, 1500, 1900, 4400, 7300][at]! * MINUTE,
    itemLevel: [82, 81, 79, 84, 82, 80, 78, 83, 82, 85][at]!,
    // The item has a line the app does not know, so none is known to be the very same.
    isWhole: false,
    more: [],
    has: Object.fromEntries(
      KEYS.flatMap((key, of) =>
        keys.includes(key)
          ? [
              [
                key,
                at === 3 && key === 'flat'
                  ? null
                  : // Never under what was asked for: the site would not have given it.
                    Math.max(
                      HAS[at]![of]! - ((at * 5 + of * 3) % (less + 1)),
                      less > 0 ? rangeWith(HAS[0]![of]!, 10).min : HAS[0]![of]!
                    )
              ]
            ]
          : []
      )
    )
  }))

export const search = {
  status: { option: 'securable' },
  stats: [],
  filters: { type_filters: { filters: {} } }
} as const
export const asked = (low: number, high: number) =>
  ({
    is: 'range',
    low,
    high,
    currency: 'divine',
    total: 23,
    at: 0,
    league: CURRENT_TRADE_LEAGUE,
    search,
    trust: 'high',
    why: 'many-near',
    sellers: 9
  }) as const
/** It has a line the app does not know. */
export const range = (low: number, high: number) =>
  ({ ...asked(low, high), atLeast: true, trust: 'low', why: 'unknown-mod' }) as const
export const choseOf = (keys: readonly string[], slack: 0 | 10 | 20 = 0): AdjustedFound['chose'] =>
  linesIn('pt')
    .filter(({ key }) => keys.includes(key))
    .map(({ key, says, value }) => ({
      key,
      says,
      min: value && rangeWith(value, slack).min,
      ...(value && slack > 0 && { max: rangeWith(value, slack).max })
    }))

/** Of the search the value came from. */
export const FOUND: ForSale = {
  chose: choseOf(KEYS),
  total: 23,
  ads: ads(KEYS)
}

const HEAD: CopiedItemCard['head'] = {
  name: 'Doom Loop',
  base: 'Sapphire Ring',
  kind: 'ring',
  rarity: 'rare',
  unusable: false
}
const TEXT = 'Item Class: Rings\r\nRarity: Rare\r\nDoom Loop\r\nSapphire Ring'
const gain = (what: 'life' | 'fire', before: number, after: number) =>
  ({ is: 'number', what, minion: false, before, after, better: true }) as const
const BETTER: CopiedResult = {
  answer: 'better',
  why: null,
  of: null,
  alone: null,
  against: 'mine',
  wornUnknown: null,
  place: { slot: 'Ring 2', out: null, skill: null },
  needs: [],
  reasons: [gain('fire', 22, 60), gain('life', 612, 705)],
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
  search: null
}

/** What it is worth is the same in every version. */
const WORTH = asked(4, 5)

/** Of who has the simple version: what it is worth and whether it serves. */
export const SIMPLE_CARD: CopiedItemCard = {
  id: 'example-simple',
  head: HEAD,
  text: TEXT,
  missed: [],
  result: BETTER,
  worth: WORTH
}

export const SEARCHED_CARD: CopiedItemCard = {
  id: 'example-search',
  head: HEAD,
  text: TEXT,
  missed: [],
  result: BETTER,
  whole: true,
  worth: WORTH,
  forSale: FOUND
}
