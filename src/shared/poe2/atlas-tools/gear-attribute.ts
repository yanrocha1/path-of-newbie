import type { Poe2Build } from '../build'

export type GearAttribute = 'strength' | 'dexterity' | 'intelligence'

const OF_DEFENCE = [
  ['armour', 'strength'],
  ['evasion', 'dexterity'],
  ['energyShield', 'intelligence']
] as const

/** The attribute most of the worn gear is of, by the defence each piece gives; a piece of two counts
 *  half for each. Null on a tie, and when the build says nothing of it. */
export function gearAttribute(build: Poe2Build | null, itemSet?: string): GearAttribute | null {
  const { items, activeItemSetId } = build?.sets ?? { items: [], activeItemSetId: '' }
  const worn = items.find(({ id }) => id === (itemSet ?? activeItemSetId))
  const count = { strength: 0, dexterity: 0, intelligence: 0 }
  for (const [slot, { header }] of Object.entries(worn?.slots ?? {})) {
    const kinds = OF_DEFENCE.filter(([defence]) => (header?.[defence] ?? 0) > 0)
    if (!slot.includes('Swap')) {
      kinds.forEach(([, attribute]) => (count[attribute] += 1 / kinds.length))
    }
  }
  const [first, second] = OF_DEFENCE.map(([, attribute]) => attribute).toSorted(
    (a, b) => count[b] - count[a]
  )
  return first && second && count[first] > count[second] ? first : null
}
