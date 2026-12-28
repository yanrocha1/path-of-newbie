import { UNKNOWN_NAME } from '../build/summary-numbers'
import { officialBase, officialUnique } from '../build/game-names'
import { selectionAtLevel } from '../build/phases'
import type { LiveFacts, Said } from './live-told'
import { OWN_SLOTS, type OwnPlace } from './own-pieces'

/** What the app had to suppose, for the AI to say so. */
export function assumedSaid({ state, build, pieces, numbers }: LiveFacts): Said {
  const unread = numbers?.status === 'calculated' ? numbers.unread : []
  const skills = 'which skills and gems they use, and the level of each'
  if (!build) {
    return { notKnown: ['every item not listed as theirs', skills] }
  }
  const { itemSetId } = selectionAtLevel(build, state.character?.level ?? null)
  const slots = build.sets.items.find(({ id }) => id === itemSetId)?.slots ?? {}
  const kept = new Set<OwnPlace>(pieces.map(({ slot }) => slot))
  return {
    itemsOfTheTarget: OWN_SLOTS.flatMap((slot) => {
      const item = slots[slot]
      return !item || kept.has(slot)
        ? []
        : [
            {
              place: slot,
              item:
                (item.rarity === 'UNIQUE' ? officialUnique(item.name) : null) ??
                officialBase(item.base) ??
                UNKNOWN_NAME
            }
          ]
    }),
    ...(unread.length > 0 ? { theirItemNotCountedIn: unread } : {}),
    notKnown: ['what they wear in the places of itemsOfTheTarget', skills]
  }
}
