import type { Poe2Build } from '../build/build-types'
import type { Poe2CompactTree } from '../tree'
import { setPath } from './set-path'
import { setsNow, type SetNow } from './sets-now'
import type { PointIn } from './weapon-sets'
import type { PointsOwner } from './way-ahead'

/** The whole list is in the tree. */
const MOST_NAMED = 24

const SUPPOSED =
  'supposed: the game never tells in which set a point was put, and the app goes by the build. The game shows how many points each set can still take: ask the player for it, and they can write it in the "Jogando" ("Playing") tab by pressing the name of the set under the tree'

const NO_ORDER =
  'not known: where the app supposes each point, some hang from nothing. Give no list and no order, and make none up: tell them to look in the game, where a point others hang from cannot be given back'

/** More points than there can be: every count of the sets would be made up. */
export const LOST =
  'not known: the points the app has of them are more than a set or their level can hold, so it lost the count. Say so, tell no number, no point already paid and no order to give back, and ask how many points the game says each of the two sets still takes: they write both in the "Jogando" ("Playing") tab'

const saidOf = ({ said, open }: SetNow, isFull: boolean): string =>
  said === 'sure'
    ? `the player read in the game that it still takes ${open}`
    : said === 'unsure'
      ? `the player read the number in the game, and points changed since without the game telling in which set: it should now take ${open}, ask them to look again`
      : isFull
        ? "by all the points the game's log told, both sets are full"
        : SUPPOSED

/** How each set of weapons is, why one is stopped, and what to give back, in order. Nothing for a build
 *  without points of one set. */
export function setsNowSaid(
  build: Poe2Build,
  tree: Poe2CompactTree,
  who: PointsOwner & { readonly level: number | null }
): Record<string, unknown> {
  const path = setPath(build, tree, who)
  if (!path) {
    return {}
  }
  if (path.isLost) {
    const [one, two] = path.rooms
    return {
      weaponSetsNow: {
        sets: LOST,
        ...(one && { set1StillTakes: one.open }),
        ...(two && { set2StillTakes: two.open })
      }
    }
  }
  const { sets, paid, change, isRead, isLoose } = setsNow(path, build, who)
  const nameOf = ({ id, set }: PointIn): string =>
    `${tree.nodes[String(id)]?.name ?? 'unknown'} (${id}, ${set === 0 ? 'common' : `set ${set}`})`
  const listed = (all: readonly PointIn[]): readonly string[] => [
    ...all.slice(0, MOST_NAMED).map(nameOf),
    ...(all.length > MOST_NAMED ? [`and ${all.length - MOST_NAMED} more`] : [])
  ]
  const wanted = path.wanted[path.stage]
  /** What goes for good is one thing, and what only makes way is another. */
  const partsOf = (all: readonly PointIn[]): Record<string, number> => {
    const ids = [...new Set(all.map(({ id }) => id))]
    const returning = ids.filter((id) => wanted?.has(id)).length
    return {
      ofThoseTheStageDoesNotUse: ids.length - returning,
      ofThoseTakenAgainLater: returning
    }
  }
  const setSaid = (one: SetNow): Record<string, unknown> => ({
    points: `${one.has} of ${one.of}`,
    howKnown: saidOf(one, path.isFull),
    ...(one.off
      ? {
          appWasWrongBy: `the game has ${one.has} in it and the app supposed ${one.has - one.off}: ${Math.abs(one.off)} ${one.off > 0 ? 'that the app takes for common ones or of the other set are in this one' : 'that the app puts in it are common ones or of the other set'}. Which ones is not known: never name them`
        }
      : {}),
    stillAskedByTheStage: one.missing,
    ...(one.isToCheck
      ? {
          askFirst:
            'by what the app only supposes this set has no place for all the stage asks. Never say that something has to be given back, which costs gold: ask how many points the game says this set still takes, and go by that'
        }
      : {}),
    ...(one.toFree > 0
      ? {
          stopped: `it takes ${one.open} of the ${one.missing} still asked: ${one.toFree} of its points have to come out for the rest to go in`,
          ...(one.unnamed > 0
            ? {
                whichOnesAreNotKnown: `the app cannot tell ${one.unnamed} of them, for the game has them in this set and the app took them for others${one.back.length > 0 ? '. giveBackInOrder has only the others' : ''}`
              }
            : {}),
          ...(one.back.length > 0
            ? { giveBackInOrder: listed(one.back), ...partsOf(one.back) }
            : { order: isLoose ? NO_ORDER : 'not known: give no list' })
        }
      : {})
  })
  const canWait = paid[0] + paid[1] > 0
  const turns = change?.turns ?? []
  const isStopped = sets.some((one) => one.toFree > 0)
  const isToAsk = sets.some((one) => one.isGuess)
  return {
    weaponSetsNow: {
      placesInEachSet: isRead
        ? "read in the game's log: what the campaign gave them"
        : 'supposed by the table of the campaign',
      set1: setSaid(sets[0]),
      set2: setSaid(sets[1]),
      ...(isStopped && canWait
        ? {
            beforeGivingBack: `nothing has to be given back yet: ${paid[0]} in set 1 and ${paid[1]} in set 2 are already paid and can be put first`
          }
        : {}),
      // Until they look, it would be an order to spend gold on a guess.
      ...(turns.length > 0 && !isToAsk
        ? {
            ...partsOf(turns.flatMap(({ back }) => back)),
            wholeChangeOfTheStage: turns.map(({ back, bridge }) => ({
              ...(back.length > 0 ? { giveBackInOrder: listed(back) } : {}),
              ...(bridge.length > 0
                ? { thenPutBeforeGoingOn: listed(bridge.flatMap((step) => step.put)) }
                : {})
            })),
            cost: 'giving points back costs gold in the game; how much is not known. In this order no point is left loose: never change it'
          }
        : {})
    }
  }
}
