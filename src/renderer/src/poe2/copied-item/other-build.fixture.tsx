// The item another build of the person wants, and how much to ask for one worth selling. All invented.
import type { CopiedItemCard, CopiedServes, LastValue } from '../../../../shared/poe2/copied-item'
import {
  CURRENT_TRADE_LEAGUE,
  type CopiedWorth,
  type TradeQuery
} from '../../../../shared/poe2/trade'
import { overTheGame } from '../glance/over-the-game.fixture-data'
import type { Poe2Language } from '../preferences/preferences-store'
import { CARD, inApp } from '../playing/pretend-app.fixture-data'

const search: TradeQuery = {
  status: { option: 'available' },
  type: 'Bone Wand',
  stats: [],
  filters: { type_filters: { filters: {} } }
}
const RANGE: Extract<CopiedWorth, { is: 'range' }> = {
  is: 'range',
  total: 37,
  at: 0,
  league: CURRENT_TRADE_LEAGUE,
  search,
  low: 10,
  high: 40,
  currency: 'exalted',
  trust: 'high',
  why: 'many-near',
  sellers: 9
}
const LICH = { className: 'lich', isAnother: false } as const
const WAND: CopiedItemCard = {
  ...CARD,
  id: 'invented-wand',
  head: { name: 'Doom Song', base: 'Bone Wand', kind: 'wand', rarity: 'rare', unusable: false },
  text: 'Item Class: Wands\r\nRarity: Rare\r\nDoom Song\r\nBone Wand',
  among: [LICH],
  asksWorth: true,
  worth: { ...RANGE, low: 0.2, high: 0.6 },
  result: {
    ...CARD.result!,
    answer: 'other-build',
    why: 'other-weapon',
    of: { is: 'character', className: 'mercenary', level: 74 },
    place: null,
    reasons: [],
    sale: { answer: 'vendor', why: 'nothing-wanted' }
  }
}
const GAIN: CopiedServes = { ...LICH, gain: { what: 'damage', percent: 12 }, ready: false }
const serves = (more: Partial<CopiedServes> = {}): CopiedItemCard => ({
  ...WAND,
  serves: { ...GAIN, ...more }
})
const { among: _none, ...ALONE } = WAND
const SELL: CopiedItemCard = { ...ALONE, id: 'invented-wand-to-sell', worth: RANGE }

const shown = (card: CopiedItemCard, language: Poe2Language = 'pt') =>
  inApp({ language, isNew: true, asksSite: true, card })

export const before = shown(WAND)
export const after = shown(serves())
export const ready = shown(serves({ ready: true }))
export const english = shown(serves({ ready: true }), 'en')
export const sellLooking = shown({ ...SELL, worth: { is: 'looking', search } })
export const sell = shown(SELL)
export const sellEnglish = shown(SELL, 'en')

export const overBefore = overTheGame(WAND, 'dark')
export const overAfter = overTheGame(serves(), 'dark')
export const overReady = overTheGame(serves({ ready: true }), 'light')
export const overSellLooking = overTheGame({ ...SELL, worth: { is: 'looking', search } }, 'dark')
export const overSell = overTheGame(SELL, 'dark')

const kept = (card: CopiedItemCard, ago: number): LastValue => {
  const { id, head, text, missed, result, worth, serves: another } = card
  const at = Date.now() - ago
  return {
    at,
    league: CURRENT_TRADE_LEAGUE,
    card: {
      id,
      head,
      text,
      missed,
      result,
      ...(another && { serves: another }),
      ...(worth?.is === 'range' && { worth: { ...worth, at } })
    }
  }
}
const values = {
  again: null,
  values: [
    kept({ ...serves(), worth: { is: 'none', search } }, 30_000),
    kept({ ...serves({ ready: true }), id: 'with-value' }, 8 * 60_000),
    kept(SELL, 40 * 60_000)
  ]
}
const last = (more: Partial<Parameters<typeof inApp>[0]> = {}) =>
  inApp({ tab: 'shop', asksSite: true, card: null, lastValues: values, ...more })
export const lastValues = last()
export const lastValuesEnglish = last({ language: 'en' })

// A two-handed weapon for who holds a one-handed one and a shield.
const GREATCLUB: CopiedItemCard = {
  ...CARD,
  id: 'invented-greatclub',
  head: {
    name: 'Doom Crack',
    base: 'Felled Greatclub',
    kind: 'twoHandMace',
    rarity: 'rare',
    unusable: false
  },
  text: 'Item Class: Two Hand Maces\r\nRarity: Rare\r\nDoom Crack\r\nFelled Greatclub',
  result: {
    ...CARD.result!,
    answer: 'trade-off',
    why: null,
    against: 'mine',
    place: {
      slot: 'Weapon 1',
      out: 'Storm Song, Wooden Club',
      outToo: 'Dusk Ward, Splintered Tower Shield',
      skill: null
    },
    reasons: [
      { is: 'number', what: 'damage', minion: false, before: 1210, after: 1740, better: true },
      { is: 'number', what: 'life', minion: false, before: 1490, after: 1400, better: false }
    ]
  }
}
export const twoHands = shown(GREATCLUB)
export const twoHandsEnglish = shown(GREATCLUB, 'en')
export const twoHandsNot = shown({
  ...GREATCLUB,
  result: { ...GREATCLUB.result!, answer: 'not-better' }
})
export const overTwoHands = overTheGame(GREATCLUB, 'dark')

// And the other way round: the weapon in use takes both hands, and what is copied takes one.
const { reasons: _reasons, ...COMPARED } = GREATCLUB.result!
const ONE_CLUB: CopiedItemCard = {
  ...CARD,
  id: 'invented-club',
  head: { name: 'Storm Song', base: 'Wooden Club', kind: 'mace', rarity: 'rare', unusable: false },
  text: 'Item Class: One Hand Maces\r\nRarity: Rare\r\nStorm Song\r\nWooden Club',
  result: {
    ...COMPARED,
    answer: 'not-better',
    place: { slot: 'Weapon 1', out: 'Doom Crack, Felled Greatclub', emptyHand: true, skill: null },
    reasons: [
      { is: 'number', what: 'damage', minion: false, before: 1740, after: 1210, better: false }
    ],
    sale: { answer: 'vendor', why: 'nothing-wanted' }
  }
}
/** With the bow goes its quiver: the longest thing said of what comes off. */
const FOR_PAIR: CopiedItemCard = {
  ...ONE_CLUB,
  id: 'invented-pair',
  result: {
    ...ONE_CLUB.result!,
    place: {
      slot: 'Weapon 1',
      out: 'Doom Thunder, Crude Bow',
      outToo: 'Dusk Feather, Broadhead Quiver',
      emptyHand: true,
      skill: null
    }
  }
}
const NEEDS_MAIN: CopiedItemCard = {
  ...ONE_CLUB,
  id: 'invented-quiver',
  head: {
    name: 'Dusk Feather',
    base: 'Broadhead Quiver',
    kind: 'quiver',
    rarity: 'rare',
    unusable: false
  },
  text: 'Item Class: Quivers\r\nRarity: Rare\r\nDusk Feather\r\nBroadhead Quiver',
  result: {
    ...COMPARED,
    answer: 'cannot-tell',
    why: 'needs-main',
    against: null,
    place: null,
    reasons: []
  }
}
export const oneHand = shown(ONE_CLUB)
export const oneHandEnglish = shown(ONE_CLUB, 'en')
export const overOneHand = overTheGame(ONE_CLUB, 'dark')
export const forPair = shown(FOR_PAIR)
export const forPairSold = shown({ ...FOR_PAIR, worth: RANGE })
export const forPairEnglish = shown(FOR_PAIR, 'en')
export const overForPair = overTheGame(FOR_PAIR, 'dark')
export const needsMain = shown(NEEDS_MAIN)
export const needsMainEnglish = shown(NEEDS_MAIN, 'en')
