// The answer over the game, with invented items.
import type { CopiedItemCard, CopiedResult } from '../../../../shared/poe2/copied-item'
import type { CopiedWorth, TradeQuery } from '../../../../shared/poe2/trade'
import { CARD } from '../playing/pretend-app.fixture-data'
import { overTheGame } from './over-the-game.fixture-data'

const copiedCard = (result: Partial<CopiedResult>): CopiedItemCard => ({
  ...CARD,
  head: { name: 'Doom Loop', base: 'Sapphire Ring', kind: 'ring', rarity: 'rare', unusable: false },
  result: {
    ...CARD.result!,
    answer: 'better',
    why: null,
    alone: null,
    against: 'mine',
    needs: [],
    reasons: [],
    moreWorse: 0,
    also: null,
    unread: null,
    unsure: false,
    missed: [],
    again: [],
    sale: null,
    ...result
  }
})

const BETTER: CopiedItemCard = {
  ...copiedCard({
    place: { slot: 'Ring 1', out: 'Old Loop, Iron Ring', skill: null },
    reasons: [
      { is: 'number', what: 'life', minion: false, before: 1420, after: 1512, better: true },
      { is: 'number', what: 'cold', minion: false, before: 41, after: 68, better: true },
      { is: 'number', what: 'mana', minion: false, before: 610, after: 588, better: false }
    ]
  }),
  id: 'item-better'
}
const WORSE: CopiedItemCard = {
  ...copiedCard({
    answer: 'not-better',
    place: { slot: 'Gloves', out: 'Dusk Grip, Stitched Gloves', skill: null },
    reasons: [
      { is: 'number', what: 'life', minion: false, before: 1420, after: 1351, better: false },
      { is: 'number', what: 'fire', minion: false, before: 75, after: 58, better: false }
    ],
    moreWorse: 2,
    sale: { answer: 'vendor', why: 'nothing-wanted' }
  }),
  id: 'item-worse',
  head: {
    name: 'Pale Clutch',
    base: 'Stitched Gloves',
    kind: 'gloves',
    rarity: 'rare',
    unusable: false
  }
}
const UNIDENTIFIED: CopiedItemCard = {
  ...copiedCard({ answer: 'cannot-tell', why: 'unidentified', place: null, against: null }),
  id: 'item-unidentified',
  head: { name: 'Rawhide Belt', base: null, kind: 'belt', rarity: 'rare', unusable: false }
}
const UNIQUE: CopiedItemCard = {
  ...copiedCard({
    answer: 'not-better',
    place: { slot: 'Helmet', out: 'Mist Crown, Felt Cap', skill: null },
    reasons: [],
    sale: { answer: 'check-price', why: 'unique' }
  }),
  id: 'item-unique',
  head: {
    name: 'Invented Halo',
    base: 'Felt Cap',
    kind: 'helmet',
    rarity: 'unique',
    unusable: false
  },
  price: {
    is: 'price',
    amount: 3.4,
    currency: 'divine',
    uncertain: false,
    at: 0,
    league: 'Invented'
  }
}
const LONGEST: CopiedItemCard = {
  ...copiedCard({
    answer: 'trade-off',
    place: { slot: 'Helmet', out: 'Mist Crown of the Long Winter, Felt Cap', skill: 'Fireball' },
    needs: [{ is: 'lack', what: 'int', missing: 24 }],
    reasons: [
      { is: 'number', what: 'damage', minion: false, before: 21400, after: 26900, better: true },
      { is: 'number', what: 'cold', minion: false, before: 75, after: 41, better: false },
      { is: 'number', what: 'life', minion: false, before: 1420, after: 1351, better: false }
    ],
    moreWorse: 3,
    unread: 'Something the numbers do not read, written at length by the game itself'
  }),
  id: 'item-longest',
  head: UNIQUE.head,
  price: { ...UNIQUE.price, uncertain: true } as CopiedItemCard['price']
}
const LOOKING: CopiedItemCard = { ...BETTER, id: 'item-looking', result: null }
const COMPARING: CopiedItemCard = {
  ...LOOKING,
  id: 'item-comparing',
  soon: {
    against: 'Old Loop, Iron Ring',
    gives: [
      { is: 'gives', what: 'life', amount: 92, percent: false, wanted: false, goal: null },
      { is: 'gives', what: 'cold', amount: 27, percent: true, wanted: false, goal: null }
    ]
  }
}

const search: TradeQuery = {
  status: { option: 'available' },
  type: 'Sapphire Ring',
  stats: [],
  filters: { type_filters: { filters: {} } }
}
const RANGE: Extract<CopiedWorth, { is: 'range' }> = {
  is: 'range',
  total: 37,
  at: 0,
  league: 'Pretend League',
  search,
  low: 3,
  high: 5,
  currency: 'exalted',
  trust: 'high',
  why: 'many-near',
  sellers: 9
}
const FEW: CopiedWorth = {
  ...RANGE,
  low: 1,
  high: 4,
  total: 2,
  trust: 'low',
  why: 'few-sellers',
  sellers: 2
}
const worth = (card: CopiedItemCard, is: CopiedWorth): CopiedItemCard => ({
  ...card,
  asksWorth: true,
  worth: is
})
/** Nothing is known of what the person wears there. */
const alone = (id: string, more: Partial<NonNullable<CopiedResult['alone']>>): CopiedItemCard => ({
  ...copiedCard({
    answer: 'alone',
    against: null,
    place: { slot: 'Ring 1', out: null, skill: null },
    alone: {
      slot: 'Ring 1',
      why: 'unknown',
      goal: 'Far Band, Gold Ring',
      meets: 'some',
      lacks: ['fire'],
      ...more
    },
    reasons: [
      { is: 'gives', what: 'cold', amount: 30, percent: true, wanted: true, goal: 45 },
      { is: 'gives', what: 'life', amount: 55, percent: false, wanted: true, goal: null },
      { is: 'gives', what: 'mana', amount: 40, percent: false, wanted: false, goal: null }
    ]
  }),
  id,
  worth: { ...RANGE, low: 1, high: 2 }
})
const NEW: CopiedItemCard = { ...alone('item-new', {}), teach: true }
const NO_GOAL = alone('item-no-goal', { goal: null, meets: null, lacks: [] })
const kept = (id: string, of: CopiedItemCard['kept']): CopiedItemCard => ({
  ...copiedCard({ answer: 'same', place: { slot: 'Ring 2', out: null, skill: null } }),
  id,
  worth: RANGE,
  ...(of && { kept: of })
})
const KEPT = kept('item-kept', {
  is: 'kept',
  slot: 'Ring 2',
  instead: [],
  already: false,
  character: null
})
const SWAPPED = kept('item-swapped', {
  is: 'kept',
  slot: 'Ring 2',
  instead: ['Old Loop'],
  already: false,
  character: null
})
const NOT_KEPT: CopiedItemCard = {
  ...worth(BETTER, RANGE),
  id: 'item-not-kept',
  kept: { is: 'not-kept', why: 'which-character' }
}

export const betterLight = overTheGame(BETTER, 'light')
export const betterDark = overTheGame(BETTER, 'dark')
export const worseLight = overTheGame(WORSE, 'light')
export const worseDark = overTheGame(WORSE, 'dark')
export const unidentifiedLight = overTheGame(UNIDENTIFIED, 'light')
export const unidentifiedDark = overTheGame(UNIDENTIFIED, 'dark')
export const uniqueLight = overTheGame(UNIQUE, 'light')
export const uniqueDark = overTheGame(UNIQUE, 'dark')
export const uniqueWorthDark = overTheGame(
  { ...UNIQUE, id: 'item-unique-worth', worth: RANGE },
  'dark'
)
export const uniqueAskingDark = overTheGame(
  { ...UNIQUE, id: 'item-unique-asking', worth: { is: 'looking', search: search } },
  'dark'
)
export const lookingDark = overTheGame(LOOKING, 'dark')
export const comparingDark = overTheGame(COMPARING, 'dark')
export const longestDark = overTheGame(LONGEST, 'dark')
export const worthLookingLight = overTheGame(worth(BETTER, { is: 'looking', search }), 'light')
export const worthLookingDark = overTheGame(worth(BETTER, { is: 'looking', search }), 'dark')
export const worthLight = overTheGame(worth(BETTER, RANGE), 'light')
export const worthDark = overTheGame(worth(BETTER, RANGE), 'dark')
export const worthFewLight = overTheGame(worth(WORSE, FEW), 'light')
export const worthFewDark = overTheGame(worth(WORSE, FEW), 'dark')
/** What a few like it ask, and what was not compared, one under the other. */
const FROM: CopiedWorth = {
  ...RANGE,
  low: 30,
  high: 30,
  currency: 'divine',
  also: [
    { low: 594, high: 594, currency: 'chaos' },
    { low: 10617, high: 10617, currency: 'exalted' }
  ],
  trust: 'low',
  why: 'set-apart',
  atLeast: true,
  closest: { low: 48.5, high: 60.5 },
  lacks: [{ is: 'fractured' }, { is: 'sanctified' }, { is: 'sockets' }]
}
const FROM_LINE: CopiedWorth = {
  ...FROM,
  lacks: [{ is: 'line', text: '56% reduced Ignite Duration on you' }, { is: 'sockets' }]
}
const FROM_LONG: CopiedWorth = {
  ...FROM,
  lacks: [
    {
      is: 'line',
      text: "41% increased Lightning Damage if you've collected an Elemental Infusion Recently"
    },
    { is: 'sanctified' },
    { is: 'sockets' }
  ]
}
export const fromDark = overTheGame(worth(WORSE, FROM), 'dark')
export const fromEnglish = overTheGame(worth(WORSE, FROM), 'dark', 'en')
export const fromLineLight = overTheGame(worth(BETTER, FROM_LINE), 'light')
export const fromLongDark = overTheGame(worth(WORSE, FROM_LONG), 'dark')
export const fromLongEnglish = overTheGame(worth(WORSE, FROM_LONG), 'dark', 'en')
export const fromLongestDark = overTheGame(worth(LONGEST, FROM_LINE), 'dark')
export const fromLongestEnglish = overTheGame(worth(LONGEST, FROM_LINE), 'dark', 'en')
export const worthNoneDark = overTheGame(worth(BETTER, { is: 'none', search }), 'dark')
export const worthLongestDark = overTheGame(worth(LONGEST, FEW), 'dark')
export const worthUnidentifiedDark = overTheGame(worth(UNIDENTIFIED, { is: 'identify' }), 'dark')
export const newDark = overTheGame(NEW, 'dark')
export const newLight = overTheGame(NEW, 'light')
export const noGoalDark = overTheGame(NO_GOAL, 'dark')
export const keptDark = overTheGame(KEPT, 'dark')
export const keptLight = overTheGame(KEPT, 'light')
export const swappedDark = overTheGame(SWAPPED, 'dark')
export const notKeptDark = overTheGame(NOT_KEPT, 'dark')

/** The same data as the approved picture. */
const hollowSong = (skill?: string): CopiedItemCard => ({
  ...copiedCard({
    place: { slot: 'Weapon 1', out: 'Dusk Branch, Attuned Wand', skill: null },
    reasons: [
      {
        is: 'number',
        what: 'damage',
        minion: false,
        before: 4180,
        after: 5560,
        better: true,
        ...(skill && { skill })
      },
      { is: 'number', what: 'mana', minion: false, before: 806, after: 851, better: true },
      { is: 'number', what: 'life', minion: false, before: 1284, after: 1237, better: false }
    ]
  }),
  id: 'item-approved',
  head: {
    name: 'Hollow Song',
    base: 'Attuned Wand',
    kind: 'wand',
    rarity: 'rare',
    unusable: false
  },
  asksWorth: true,
  worth: { ...RANGE, low: 12, high: 18, total: 137 }
})
export const approved = overTheGame(hollowSong(), 'dark')
/** The picture of the README. */
export const approvedEnglish = overTheGame(hollowSong('Essence Drain'), 'dark', 'en')
