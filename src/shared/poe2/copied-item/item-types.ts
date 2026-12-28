import { officialBase, officialUnique } from '../build/game-names'
import { headOfItem, isNotWorn, kindOfClass } from './item-text'

/** What is not worn, by what the player does with it. `coin`: what others are paid with; `socketed`: what
 *  goes in a socket and is no rune; `entry`: what is spent to go in somewhere; `other`: of a class the app
 *  knows and has no word for; `unknown`: the app has no idea of what it is. */
export const ITEM_TYPES = [
  'tablet',
  'waystone',
  'coin',
  'currency',
  'essence',
  'rune',
  'socketed',
  'omen',
  'fragment',
  'breachstone',
  'logbook',
  'entry',
  'relic',
  'gem',
  'support',
  'uncut',
  'quest',
  'other',
  'unknown'
] as const
export type ItemType = (typeof ITEM_TYPES)[number]

const TYPES: Readonly<Record<string, ItemType>> = {
  Tablet: 'tablet',
  Waystones: 'waystone',
  Currency: 'currency',
  'Stackable Currency': 'currency',
  Augment: 'socketed',
  Omen: 'omen',
  'Map Fragments': 'fragment',
  'Misc Map Items': 'fragment',
  Breachstones: 'breachstone',
  'Expedition Logbook': 'logbook',
  'Expedition Logbooks': 'logbook',
  'Inscribed Ultimatum': 'entry',
  'Trial Coins': 'entry',
  'Pinnacle Keys': 'entry',
  'Vault Keys': 'entry',
  Relics: 'relic',
  'Sanctified Relics': 'relic',
  'Small Relics': 'relic',
  'Medium Relics': 'relic',
  'Large Relics': 'relic',
  'Skill Gems': 'gem',
  'Support Gems': 'support',
  'Uncut Skill Gems': 'uncut',
  'Uncut Support Gems': 'uncut',
  'Uncut Spirit Gems': 'uncut',
  'Quest Items': 'quest',
  'Instance Local Items': 'quest'
}
/** For a class that is not known: the game says these where the rarity would be. */
const BY_RARITY: Readonly<Record<string, ItemType>> = {
  Gem: 'gem',
  Currency: 'currency',
  Quest: 'quest'
}
/** Nobody sells these: they are what everything else is paid with. */
const COINS: ReadonlySet<string> = new Set(['Exalted Orb', 'Chaos Orb', 'Divine Orb'])
const ESSENCE = /\b(?:Essence|Essência)\b/
const RUNE = /\b(?:Rune|Runa)\b/

/** The game gives them no class of their own, and their name tells. */
function byName(type: ItemType, name: string): ItemType {
  if (type === 'currency') {
    return COINS.has(name) ? 'coin' : ESSENCE.test(name) ? 'essence' : 'currency'
  }
  return type === 'socketed' && RUNE.test(name) ? 'rune' : type
}

/** Of the character or of the account, so nobody can buy them. */
const NOT_FOR_TRADE: ReadonlySet<string> = new Set([
  'Hidden Items',
  'Hideout Doodads',
  'Microtransactions',
  'Pantheon Souls'
])
/** The words of the game in English; those in Portuguese were not seen on an item. */
const BOUND = /^[^\S\n]*(?:Account Bound|Vinculado à Conta)\.?[^\S\n]*$/im

/** Whether it can be sold and has a price of its own: a coin is what the price is said in. */
export const isForTrade = (type: ItemType, english: string): boolean =>
  type !== 'coin' && !isBound(type, english)

/** These come in piles, so they change hands in the currency exchange of the game, and almost never at
 *  once on the site: seen there of a logbook and of a Simulacrum. */
const EXCHANGED: ReadonlySet<ItemType> = new Set([
  'currency',
  'essence',
  'rune',
  'socketed',
  'omen',
  'uncut',
  'fragment',
  'breachstone',
  'logbook'
])
export const isExchanged = (type: ItemType, english: string): boolean =>
  isForTrade(type, english) && (EXCHANGED.has(type) || /^\s*Stack Size: /m.test(english))

/** Nobody can buy it. */
export const isBound = (type: ItemType, english: string): boolean =>
  type === 'quest' ||
  BOUND.test(english) ||
  NOT_FOR_TRADE.has(/^\s*Item Class: *(.*)$/m.exec(english)?.[1]?.trim() ?? '')

const RARITIES: ReadonlySet<string> = new Set([
  'Normal',
  'Magic',
  'Rare',
  'Unique',
  'Relic',
  'Gem',
  'Currency',
  'Divination Card',
  'Quest'
])

/** The same of any item, worn or not. */
export function isBoundItem(english: string): boolean {
  const type = typeOfItem(english)
  return type ? isBound(type, english) : BOUND.test(english)
}

/** By its text in English. Null for what is worn, for what only the engine can tell, and for a language
 *  the app does not read. */
export function typeOfItem(english: string): ItemType | null {
  const after = (label: string): string =>
    new RegExp(`^[^\\S\\n]*${label}: *(.*)$`, 'm').exec(english)?.[1]?.trim() ?? ''
  const [itemClass, rarity] = [after('Item Class'), after('Rarity')]
  if (!RARITIES.has(rarity) || kindOfClass(itemClass)) {
    return null
  }
  const { name, base } = headOfItem(english)
  const known = Object.hasOwn(BY_RARITY, rarity) ? BY_RARITY[rarity]! : null
  const type = Object.hasOwn(TYPES, itemClass) ? TYPES[itemClass]! : known
  if (type) {
    // Of the character, whatever its class is.
    return rarity === 'Quest' ? 'quest' : byName(type, name ?? '')
  }
  if (isNotWorn(english)) {
    return 'other'
  }
  const mayBeWorn = officialBase(base ?? name ?? '') ?? officialUnique(name ?? '')
  return mayBeWorn ? null : 'unknown'
}
