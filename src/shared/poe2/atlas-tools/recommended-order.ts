// The order to fill the main Atlas tree in. Guides of the game's version 1.0 (December 2026) agree on
// the opening; it is opinion, not data of the game. When the game changes, only this file does: a name
// the app's Atlas does not have is skipped, and a test tells which.

export type RecommendedPoint = {
  /** As the English Atlas writes it. */
  readonly name: string
  /** What to pick in it, in the words of the game. Changing it later is free. */
  readonly choose?: { readonly en: string; readonly pt: string }
}

export const RECOMMENDED_VERSION = '1.0'

const PACK_SIZE = { en: 'pack size', pt: 'tamanho do grupo' }
const RARITY = { en: 'rarity', pt: 'raridade' }

export const RECOMMENDED_MAIN: readonly RecommendedPoint[] = [
  { name: 'Scattered Relics' },
  { name: 'Seasonal Blessing' },
  { name: 'Eons of Contamination' },
  { name: 'Fellow Outcasts' },
  { name: 'Dressed in Fineries' },
  { name: 'Eons of Domination' },
  { name: "Edict's Aftermath" },
  { name: 'Multi-Dimensional Lattice' },
  { name: 'Eons of Escalation' },
  { name: 'Water Adept' },
  { name: 'Forest Adept' },
  { name: 'Adaptive Biology' },
  { name: 'Mutating Monsters' },
  // Never Effectiveness this early: it makes the monsters stronger.
  { name: 'The Journey Ahead', choose: PACK_SIZE },
  { name: 'Evolving Throngs', choose: PACK_SIZE },
  { name: 'Nemesis Rising', choose: RARITY },
  { name: 'Environment of the Exceptional' },
  { name: 'Spires of the Precursors' },
  { name: 'Precursor Influence' },
  { name: "Matriarch's Power" },
  { name: "Patriarch's Power" },
  { name: 'Divine Power' },
  { name: "Cataclysm's Wake" },
  { name: 'Civil Turmoil' }
]
