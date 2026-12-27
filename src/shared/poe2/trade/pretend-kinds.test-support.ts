/** What a pretend market sells. Every weight and every price here is our invention. */
export type Random = () => number
/** Mulberry32: the same seed always gives the same market. */
export function randomOf(seed: number): Random {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state)
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4_294_967_296
  }
}
export const between = (random: Random, low: number, high: number): number =>
  low + (high - low) * random()
export const bell = (random: Random): number =>
  Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random())

export type Mod = readonly [
  line: string,
  low: number,
  high: number,
  /** How much people pay for the best of it; the app does not know it, and each league moves it. */
  wanted: number,
  step?: number
]
const LIFE: Mod = ['+# to maximum Life', 20, 120, 1.3]
const FIRE: Mod = ['+#% to Fire Resistance', 8, 45, 0.7]
const COLD: Mod = ['+#% to Cold Resistance', 8, 45, 0.7]
const LIGHTNING: Mod = ['+#% to Lightning Resistance', 8, 45, 0.7]
const CHAOS: Mod = ['+#% to Chaos Resistance', 4, 27, 1]
const RARITY: Mod = ['#% increased Rarity of Items found', 6, 25, 0.6]
const MANA: Mod = ['+# to maximum Mana', 15, 160, 0.3]
const STRENGTH: Mod = ['+# to Strength', 5, 33, 0.1]
const DEXTERITY: Mod = ['+# to Dexterity', 5, 33, 0.1]
const THORNS: Mod = ['# to # Physical Thorns damage', 5, 200, 0]
const LIGHT: Mod = ['#% increased Light Radius', 5, 15, 0]
const STUN: Mod = ['+# to Stun Threshold', 10, 200, 0.05]
const ACCURACY: Mod = ['+# to Accuracy Rating', 40, 450, 0.2]

export type Kind = {
  readonly itemClass: string
  readonly category: string
  readonly bases: readonly string[]
  readonly mods: readonly Mod[]
  /** Of the base, and how much its own mods make of it. */
  readonly shield?: readonly [least: number, most: number]
  readonly weapon?: true
}
export const PRETEND_KINDS = {
  boots: {
    itemClass: 'Boots',
    category: 'armour.boots',
    bases: ['Rough Greaves', 'Laced Boots', 'Straw Sandals'],
    shield: [15, 80],
    mods: [
      ['#% increased Movement Speed', 10, 35, 2.4, 5],
      LIFE,
      FIRE,
      COLD,
      LIGHTNING,
      CHAOS,
      RARITY,
      MANA,
      STRENGTH,
      STUN
    ]
  },
  gloves: {
    itemClass: 'Gloves',
    category: 'armour.gloves',
    bases: ['Stocky Mitts', 'Suede Bracers', 'Torn Gloves'],
    shield: [12, 70],
    mods: [
      ['Adds # to # Physical Damage to Attacks', 3, 16, 1.2],
      ['#% increased Attack Speed', 5, 16, 1.4],
      ['#% increased Critical Damage Bonus', 10, 34, 0.8],
      LIFE,
      FIRE,
      COLD,
      LIGHTNING,
      CHAOS,
      ACCURACY,
      MANA,
      LIGHT
    ]
  },
  body: {
    itemClass: 'Body Armours',
    category: 'armour.chest',
    bases: ['Vile Robe', 'Leather Vest', 'Rusted Cuirass'],
    shield: [60, 260],
    mods: [
      ['+# to Spirit', 20, 60, 1.8],
      LIFE,
      FIRE,
      COLD,
      LIGHTNING,
      CHAOS,
      THORNS,
      STUN,
      STRENGTH,
      MANA
    ]
  },
  ring: {
    itemClass: 'Rings',
    category: 'accessory.ring',
    bases: ['Iron Ring', 'Lazuli Ring', 'Gold Ring'],
    mods: [
      LIFE,
      FIRE,
      COLD,
      LIGHTNING,
      CHAOS,
      ['Adds # to # Physical Damage to Attacks', 3, 15, 1.1],
      ['#% increased Cast Speed', 5, 16, 0.9],
      RARITY,
      MANA,
      STRENGTH,
      DEXTERITY,
      ACCURACY
    ]
  },
  belt: {
    itemClass: 'Belts',
    category: 'accessory.belt',
    bases: ['Rawhide Belt', 'Linen Belt', 'Heavy Belt'],
    mods: [
      LIFE,
      FIRE,
      COLD,
      LIGHTNING,
      CHAOS,
      STRENGTH,
      MANA,
      STUN,
      THORNS,
      ['+# to Armour', 20, 240, 0.2]
    ]
  },
  amulet: {
    itemClass: 'Amulets',
    category: 'accessory.amulet',
    bases: ['Crimson Amulet', 'Jade Amulet', 'Amber Amulet'],
    mods: [
      ['+# to Level of all Spell Skills', 1, 3, 2.4, 1],
      ['+# to Spirit', 20, 50, 1.6],
      LIFE,
      ['#% increased maximum Energy Shield', 10, 50, 1.2],
      FIRE,
      COLD,
      LIGHTNING,
      CHAOS,
      RARITY,
      MANA,
      STRENGTH,
      DEXTERITY
    ]
  },
  bow: {
    itemClass: 'Bows',
    category: 'weapon.bow',
    bases: ['Crude Bow', 'Shortbow', 'Warden Bow'],
    weapon: true,
    mods: [
      ['+# to Level of all Projectile Skills', 1, 5, 1.5, 1],
      ['#% increased Critical Damage Bonus', 10, 39, 0.8],
      ACCURACY,
      DEXTERITY,
      STRENGTH,
      LIGHT
    ]
  },
  wand: {
    itemClass: 'Wands',
    category: 'weapon.wand',
    bases: ['Withered Wand', 'Bone Wand', 'Attuned Wand'],
    mods: [
      ['+# to Level of all Spell Skills', 1, 5, 2.2, 1],
      ['#% increased Spell Damage', 25, 119, 1.5],
      ['#% increased Cast Speed', 9, 32, 1.4],
      ['#% increased Critical Hit Chance for Spells', 27, 73, 0.9],
      MANA,
      STRENGTH,
      LIGHT,
      ['#% increased Mana Regeneration Rate', 10, 69, 0.2]
    ]
  },
  jewel: {
    itemClass: 'Jewels',
    category: 'jewel',
    bases: ['Ruby', 'Emerald', 'Sapphire'],
    mods: [
      ['#% increased Spell Damage', 5, 15, 0.9],
      ['#% increased Critical Damage Bonus', 10, 20, 1.1],
      ['#% increased maximum Energy Shield', 10, 20, 1.2],
      ['#% increased Mana Regeneration Rate', 5, 15, 0.2],
      ['#% increased Cast Speed', 2, 4, 0.9],
      ['#% increased Attack Speed', 2, 4, 0.9],
      ['#% increased Light Radius', 5, 15, 0],
      ['+# to Stun Threshold', 5, 20, 0]
    ]
  },
  unique: {
    itemClass: 'Rings',
    category: 'accessory.ring',
    bases: ['Gold Ring'],
    mods: [LIFE, FIRE, RARITY]
  }
} as const satisfies Record<string, Kind>
export type PretendKind = keyof typeof PRETEND_KINDS
export const PRETEND_KIND_NAMES = Object.keys(PRETEND_KINDS) as PretendKind[]

/** For `readUniqueRolls`: three invented ones, and how much each is worth. */
export const UNIQUES = [
  ['Pretend Bond', 3],
  ['Pretend Vow', 60],
  ['Pretend Oath', 900]
] as const
export const PRETEND_UNIQUES = UNIQUES.map(
  ([name]) =>
    `[[\n${name}\nGold Ring\n+(40-80) to maximum Life\n+(10-30)% to Fire Resistance\n(6-15)% increased Rarity of Items found\n]]`
).join(',')
