import type { ItemKind } from '../../../../shared/poe2/build/item-kinds'
import type { GameWords } from '../../../../shared/poe2/game-language'
import type { ItemSlot } from '../../../../shared/poe2/highlight-targets'
import type { GemWarnings, LevelingPiece } from '../../../../shared/poe2/leveling'
import type { Poe2Texts, TextKey } from '../i18n/texts'

type Say = Poe2Texts['t']

const SLOT_NAMES = {
  weapon: 'slotWeapon1',
  offhand: 'slotWeapon2',
  helmet: 'slotHelmet',
  body: 'slotBody',
  gloves: 'slotGloves',
  boots: 'slotBoots',
  belt: 'slotBelt',
  amulet: 'slotAmulet',
  ring1: 'slotRing1',
  ring2: 'slotRing2',
  lifeFlask: 'slotFlask1',
  manaFlask: 'slotFlask2',
  charm1: 'slotCharm1',
  charm2: 'slotCharm2',
  charm3: 'slotCharm3'
} as const satisfies Record<ItemSlot, TextKey>

/** By the game's own words, where it has one for the kind. */
const HELD: Partial<Record<ItemKind, string>> = {
  quarterstaff: 'Quarterstaff',
  bow: 'Bow',
  crossbow: 'Crossbow',
  spear: 'Spear',
  dagger: 'Dagger',
  claw: 'Claw',
  flail: 'Flail',
  wand: 'Wand',
  sceptre: 'Sceptre',
  staff: 'Staff',
  talisman: 'Talisman',
  focus: 'Focus',
  quiver: 'Quiver',
  buckler: 'Buckler',
  twoHandMace: 'Two Hand Mace',
  twoHandAxe: 'Two Hand Axe',
  twoHandSword: 'Two Hand Sword'
}
/** An author who writes only this may mean one of two hands. */
const HELD_ANY: Partial<Record<ItemKind, TextKey>> = {
  mace: 'levelMace',
  axe: 'levelAxe',
  sword: 'levelSword',
  shield: 'levelShield'
}

/** As one says it in a sentence, in the language of the app: the game's own names begin with a capital. */
const NEEDED: Readonly<Record<string, TextKey>> = {
  Bow: 'levelABow',
  Crossbow: 'levelACrossbow',
  Dagger: 'levelADagger',
  Quarterstaff: 'levelAQuarterstaff',
  Spear: 'levelASpear',
  Talisman: 'levelATalisman'
}
const HIS: ReadonlySet<string> = new Set(['Bow', 'Quarterstaff', 'Talisman'])

/** The weapon a gem does not work without: any of its kind does, and the guide's comes in later. */
export function neededOf(
  { weapons, from, weaponSet }: NonNullable<GemWarnings['needs']>,
  t: Say,
  words: GameWords
): string {
  const names = weapons
    .map((name) => (NEEDED[name] ? t(NEEDED[name]) : words.name('words', name)))
    .join(` ${t('levelOr')} `)
  const [only = ''] = weapons
  const isHis = weapons.length === 1 && HIS.has(only)
  const needs = t('levelNeeds', { names })
  if (from === null) {
    return needs
  }
  const when = weaponSet
    ? t('levelNeedsInSet', { level: from, n: weaponSet })
    : t('levelNeedsAt', { level: from })
  return `${needs}. ${t(isHis ? 'levelNeedsHis' : 'levelNeedsHer')} ${when}`
}
/** Where a piece goes, and of which set of weapons in a build with both. */
export function placeOf({ slot, weaponSet }: LevelingPiece, t: Say): string {
  const place = t(SLOT_NAMES[slot])
  return weaponSet ? t('improveOfSet', { place, n: weaponSet }) : place
}

/** What the guide says is to be in the hand, when it names no piece. */
export function heldName({ held }: LevelingPiece, t: Say, words: GameWords): string | null {
  const [name, key] = held ? [HELD[held], HELD_ANY[held]] : []
  return name ? words.name('words', name) : key ? t(key) : null
}
