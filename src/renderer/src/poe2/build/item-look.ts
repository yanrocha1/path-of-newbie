import type { Poe2BuildItem, Poe2ItemRarity } from '../../../../shared/poe2/build'
import { officialBase } from '../../../../shared/poe2/build/game-names'
import type { PictureKey } from '../../../../shared/poe2/game-pictures'

export { itemKind, type ItemKind } from '../../../../shared/poe2/build/item-kinds'
export type RarityLook = 'normal' | 'magic' | 'rare' | 'unique'

export function rarityLook(rarity: Poe2ItemRarity): RarityLook {
  switch (rarity) {
    case 'MAGIC':
      return 'magic'
    case 'RARE':
      return 'rare'
    case 'UNIQUE':
    case 'RELIC':
      return 'unique'
    default:
      return 'normal'
  }
}

/** The game's base. A magic item's written one carries its affixes too. */
export function baseName(item: Poe2BuildItem): string {
  return officialBase(item.base) ?? item.base
}

/** The game's own picture of a piece. A unique has one of its own, and we never show another item's. */
export function piecePicture(piece: {
  isUnique: boolean
  name: string | null
  base: string | null
}): PictureKey | null {
  const { isUnique, name, base } = piece
  // One not identified yet has only its base to show, where the name would be.
  const isNamed = base !== null && base !== name
  const isKnown = isUnique && (isNamed || name === null || officialBase(name) === null)
  const written = isKnown ? name : (base ?? name)
  return written === null
    ? null
    : isKnown
      ? `unique:${written}`
      : `base:${officialBase(written) ?? written}`
}

/** Rares and uniques go by their own name; the others by their base, without the affixes. */
export function shortName(item: Poe2BuildItem): string {
  return item.rarity === 'NORMAL' || item.rarity === 'MAGIC' ? baseName(item) : item.name
}

const CHARM_SLOTS = /^(?:has )?\+?(\d+) charm slots?$/i
const MOST_CHARMS = 3

/** Places for charms, as the worn pieces' own lines say. Something else may give one more, and only
 *  the engine counts it. */
export function charmPlaces(worn: readonly Poe2BuildItem[]): number {
  const total = worn
    .flatMap((item) => item.lines)
    .reduce((sum, line) => sum + Number(CHARM_SLOTS.exec(line.trim())?.[1] ?? 0), 0)
  return Math.min(MOST_CHARMS, total)
}

/** The places to show and how many charms do not fit. The engine turns on the first ones worn; until
 *  it says how many (`limit`), every worn one is shown and none is called left out. */
export function charmsInBelt<Slot>(
  slots: readonly Slot[],
  isWorn: (slot: Slot) => boolean,
  limit: number | null,
  written: number
): { readonly places: readonly Slot[]; readonly leftOut: number } {
  const worn = slots.filter(isWorn)
  const fit = limit === null ? worn : worn.slice(0, limit)
  const empty = slots
    .filter((slot) => !isWorn(slot))
    .slice(0, Math.max(0, (limit ?? written) - fit.length))
  return {
    places: slots.filter((slot) => fit.includes(slot) || empty.includes(slot)),
    leftOut: worn.length - fit.length
  }
}
