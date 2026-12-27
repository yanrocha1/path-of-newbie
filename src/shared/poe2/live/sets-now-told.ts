import type { Poe2Build } from '../build/build-types'
import type { Poe2CompactTree } from '../tree'
import { setPath } from './set-path'
import { setsNow, type SetNow } from './sets-now'
import type { PointIn } from './weapon-sets'
import type { PointsOwner } from './way-ahead'

/** The whole list is in the tree. */
const MOST_NAMED = 24

const SUPPOSED =
  'supposed: the game never tells in which set a point was put, and the app goes by the build. The game shows how many points each set can still take: ask the player for it, and they can write it in the Playing tab by pressing the name of the set under the tree'

const saidOf = ({ said, open }: SetNow): string =>
  said === 'sure'
    ? `the player read in the game that it still takes ${open}`
    : said === 'unsure'
      ? `the player read the number in the game, and points changed since without the game telling in which set: it should now take ${open}, ask them to look again`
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
  const { sets, paid, change, isRead } = setsNow(path, build, who)
  const nameOf = ({ id, set }: PointIn): string =>
    `${tree.nodes[String(id)]?.name ?? 'unknown'} (${id}, ${set === 0 ? 'common' : `set ${set}`})`
  const listed = (all: readonly PointIn[]): readonly string[] => [
    ...all.slice(0, MOST_NAMED).map(nameOf),
    ...(all.length > MOST_NAMED ? [`and ${all.length - MOST_NAMED} more`] : [])
  ]
  const setSaid = (one: SetNow): Record<string, unknown> => ({
    points: `${one.has} of ${one.of}`,
    howKnown: saidOf(one),
    ...(one.off
      ? {
          appWasWrongBy: `the game has ${one.has} in it and the app supposed ${one.has - one.off}: ${Math.abs(one.off)} ${one.off > 0 ? 'that the app takes for common ones or of the other set are in this one' : 'that the app puts in it are common ones or of the other set'}. Which ones is not known: never name them`
        }
      : {}),
    stillAskedByTheStage: one.missing,
    ...(one.back.length > 0 || one.unnamed > 0
      ? {
          stopped:
            one.unnamed > 0
              ? `it takes ${one.open} of the ${one.missing} still asked: the game has ${one.unnamed} more points in it than the app can tell, and which ones is not known. Going through giveBackInOrder, the number in the game goes up when one of them was of this set`
              : 'it is full of points the stage does not use: it goes on only after they are given back',
          giveBackInOrder: listed(one.back)
        }
      : {})
  })
  const canWait = paid[0] + paid[1] > 0
  const turns = change?.turns ?? []
  const isStopped = sets.some((one) => one.back.length > 0 || one.unnamed > 0)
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
      ...(turns.length > 0
        ? {
            wholeChangeOfTheStage: turns.map(({ back, bridge }) => ({
              giveBackInOrder: listed(back),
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
