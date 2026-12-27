import { describe, expect, it } from 'vitest'
import { headOfItem, isItemText, isNotWorn, itemAlone, LONGEST_COPY } from './item-text'

const RING =
  'Item Class: Rings\r\nRarity: Rare\r\nDoom Loop\r\nSapphire Ring\r\n--------\r\nItem Level: 75\r\n--------\r\n+55 to maximum Life\r\n'

describe('isItemText', () => {
  it.each([
    ['as the game copies it', RING],
    ['with spaces around', `\n  ${RING}\n`],
    ['from the trade site, without its class', 'Rarity: Rare\nLoop\nSapphire Ring\n--------\n+5'],
    [
      'with the game in Portuguese',
      'Classe do Item: Anéis\nRaridade: Raro\nLaço\n--------\n+55 de Vida máxima'
    ],
    ['with the game in Korean', '아이템 종류: 반지\n아이템 희귀도: 희귀\n반지\n--------\n생명력']
  ])('knows an item %s', (_how, text) => {
    expect(isItemText(text)).toBe(true)
  })

  it.each([
    ['nothing', ''],
    ['a password', 'hunter2-Correct-Horse'],
    ['a message about an item', 'look: Item Class: Rings, Rarity: Rare'],
    ['a note with a rule', 'Shopping\n--------\nmilk'],
    ['a table with a column called Rarity', 'Name: x\nRarity: Rare\n--------\n1'],
    ['an item without its rules', 'Item Class: Rings\nRarity: Rare\nDoom Loop'],
    ['a build code', 'eNrtXVtz2zYWfs-v4Pg9'.repeat(400)],
    ['an item longer than any of the game', `${RING}${'a'.repeat(LONGEST_COPY)}`]
  ])('leaves alone %s', (_what, text) => {
    expect(isItemText(text)).toBe(false)
  })
})

/** Every name in the game's list of classes (repoe-fork.github.io/poe2/item_classes.json, 2026-12-24). */
const WORN = `Life Flasks, Mana Flasks, Charms, Amulets, Rings, Belts, Gloves, Boots, Body Armours, Helmets,
  Claws, Daggers, Wands, One Hand Swords, One Hand Axes, One Hand Maces, Bows, Staves, Two Hand Swords,
  Two Hand Axes, Two Hand Maces, Quarterstaves, Quivers, Sceptres, Spears, Crossbows, Flails, Talismans,
  Traps, Fishing Rods, Foci, Bucklers, Tower Shields, Targes, Crest Shields, Jewels`
/** Worn, but the app has no picture or place for them yet. */
const WORN_ELSEWHERE = 'Transcendent Arm, Transcendent Leg, Coin'
/** Left from the first game: nothing says what they would be in this one. */
const UNKNOWN = 'Abyss Jewels, Trinkets'
const NOT_WORN = `Currency, Stackable Currency, Skill Gems, Support Gems, Uncut Skill Gems, Uncut Support Gems,
  Uncut Spirit Gems, Augment, Omen, Tablet, Waystones, Map Fragments, Misc Map Items, Breachstones,
  Expedition Logbook, Expedition Logbooks, Inscribed Ultimatum, Trial Coins, Pinnacle Keys, Vault Keys,
  Wombgifts, Relics, Sanctified Relics, Small Relics, Medium Relics, Large Relics, Quest Items,
  Instance Local Items, Hidden Items, Hideout Doodads, Microtransactions, Divination Cards, Leaguestones,
  Pantheon Souls, Pieces, Shards, Shard Hearts, Incursion Items, Incubators, Delve Socketable Currency,
  Delve Stackable Socketable Currency, Atlas Upgrade Items, Contracts, Blueprints, Heist Gear, Heist Tools,
  Heist Cloaks, Heist Brooches, Heist Targets, Archnemesis Mods, Sentinels, Memories`
const names = (list: string): string[] => list.split(',').map((one) => one.trim())
const ofClass = (itemClass: string): string =>
  `Item Class: ${itemClass}\nRarity: Rare\nA\nB\n--------`

describe('the classes of the game', () => {
  it('are all here, each once', () => {
    const all = [WORN, WORN_ELSEWHERE, UNKNOWN, NOT_WORN].flatMap(names)
    expect(new Set(all).size).toBe(all.length)
    expect(all).toHaveLength(93)
  })

  it.each(names(WORN))('%s are worn, and have a picture', (itemClass) => {
    expect(isNotWorn(ofClass(itemClass))).toBe(false)
    expect(headOfItem(ofClass(itemClass)).kind).not.toBeNull()
  })

  it.each([...names(WORN_ELSEWHERE), ...names(UNKNOWN), 'A Class of Next Year', ''])(
    '"%s" is left for the engine to try',
    (itemClass) => {
      expect(isNotWorn(ofClass(itemClass))).toBe(false)
    }
  )

  it.each(names(NOT_WORN))('%s are not worn', (itemClass) => {
    expect(isNotWorn(ofClass(itemClass))).toBe(true)
  })

  it('has one picture for the three shields, as for the class they were before', () => {
    const { kind } = headOfItem(ofClass('Shields'))
    expect(
      ['Tower Shields', 'Targes', 'Crest Shields'].map((one) => headOfItem(ofClass(one)).kind)
    ).toEqual([kind, kind, kind])
  })
})

describe('headOfItem', () => {
  it('reads what is drawn before the numbers are there', () => {
    expect(headOfItem(RING)).toEqual({
      name: 'Doom Loop',
      base: 'Sapphire Ring',
      kind: 'ring',
      rarity: 'rare',
      unusable: false
    })
  })

  it('draws one cut after the rarity without a made-up name', () => {
    expect(headOfItem('Item Class: Rings\nRarity: Rare\n--------')).toEqual({
      name: null,
      base: null,
      kind: 'ring',
      rarity: 'rare',
      unusable: false
    })
  })

  it('names one in another language, so the person sees which it is', () => {
    expect(
      headOfItem('Classe do Item: Anéis\nRaridade: Raro\nLaço\nAnel de Safira\n--------')
    ).toEqual({
      name: 'Laço',
      base: 'Anel de Safira',
      kind: null,
      rarity: 'normal',
      unusable: false
    })
  })
})

describe('an item the person cannot use yet', () => {
  const SAID = 'You cannot use this item. Its stats will be ignored\r\n--------\r\n'
  const unusable = RING.replace('Rarity: Rare\r\n', `Rarity: Rare\r\n${SAID}`)

  it('is named by its name, not by what the game says of the person', () => {
    expect(isItemText(unusable)).toBe(true)
    expect(headOfItem(unusable)).toEqual({ ...headOfItem(RING), unusable: true })
  })

  it('goes on without that sentence, and any other as it came', () => {
    expect(itemAlone(unusable)).toBe(RING.trim())
    expect(itemAlone(RING)).toBe(RING)
  })

  it('is also known without its class, or with one name only', () => {
    const bare = `Rarity: Magic\n${SAID.replaceAll('\r', '')}Iron Ring of the Fox\n--------\n+5`
    expect(headOfItem(bare)).toMatchObject({ name: 'Iron Ring of the Fox', unusable: true })
    expect(headOfItem('Rarity: Normal\nIron Ring\n--------\n+5')).toMatchObject({
      name: 'Iron Ring',
      unusable: false
    })
  })
})
