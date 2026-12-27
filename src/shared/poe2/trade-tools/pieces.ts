import type { ItemKind } from '../build/item-kinds'

/** Each kind of piece by the name the AI writes, with the site's name for it. */
export const PIECES = {
  helmet: ['armour.helmet', 'helmet'],
  'body armour': ['armour.chest', 'body'],
  gloves: ['armour.gloves', 'gloves'],
  boots: ['armour.boots', 'boots'],
  shield: ['armour.shield', 'shield'],
  buckler: ['armour.buckler', 'buckler'],
  focus: ['armour.focus', 'focus'],
  quiver: ['armour.quiver', 'quiver'],
  ring: ['accessory.ring', 'ring'],
  amulet: ['accessory.amulet', 'amulet'],
  belt: ['accessory.belt', 'belt'],
  wand: ['weapon.wand', 'wand'],
  staff: ['weapon.staff', 'staff'],
  sceptre: ['weapon.sceptre', 'sceptre'],
  quarterstaff: ['weapon.warstaff', 'quarterstaff'],
  bow: ['weapon.bow', 'bow'],
  crossbow: ['weapon.crossbow', 'crossbow'],
  spear: ['weapon.spear', 'spear'],
  flail: ['weapon.flail', 'flail'],
  talisman: ['weapon.talisman', 'talisman'],
  'one hand mace': ['weapon.onemace', 'mace'],
  'two hand mace': ['weapon.twomace', 'twoHandMace'],
  'one hand axe': ['weapon.oneaxe', 'axe'],
  'two hand axe': ['weapon.twoaxe', 'twoHandAxe'],
  'one hand sword': ['weapon.onesword', 'sword'],
  'two hand sword': ['weapon.twosword', 'twoHandSword'],
  dagger: ['weapon.dagger', 'dagger'],
  claw: ['weapon.claw', 'claw'],
  jewel: ['jewel', 'jewel'],
  'life flask': ['flask.life', 'lifeFlask'],
  'mana flask': ['flask.mana', 'manaFlask']
} as const satisfies Record<string, readonly [string, ItemKind]>
export type PieceName = keyof typeof PIECES
export const PIECE_NAMES = Object.keys(PIECES) as PieceName[]

/** What is searched another way: nobody wears it, or the site's name for it is not sure. */
export const OTHER_PIECES = ['charm', 'tablet', 'waystone', 'relic', 'logbook'] as const
export type OtherPiece = (typeof OTHER_PIECES)[number]
export type AnyPiece = PieceName | OtherPiece
export const ANY_PIECES: readonly AnyPiece[] = [...PIECE_NAMES, ...OTHER_PIECES]

/** What each tablet does to a map, by the site's own number, which also counts its uses left. */
export const MECHANICS = {
  breach: 'implicit.stat_2219129443',
  delirium: 'implicit.stat_3879011313',
  ritual: 'implicit.stat_3166002380',
  expedition: 'implicit.stat_1714888636',
  abyss: 'implicit.stat_2369421690',
  irradiated: 'implicit.stat_4041853756',
  overseer: 'implicit.stat_3376302538',
  temple: 'implicit.stat_3035440454'
} as const
export type Mechanic = keyof typeof MECHANICS
export const MECHANIC_NAMES = Object.keys(MECHANICS) as Mechanic[]
