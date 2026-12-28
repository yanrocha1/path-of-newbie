import type { Poe2CompactTree } from '../tree'
import { ascendancySaid } from './ascendancy-order'
import type { Poe2Build, Poe2TreeSpec } from '../build'
import { mostEverAt } from './level-points'
import type { SetPath } from './set-path'
import { setsNow } from './sets-now'
import { LOST } from './sets-now-told'
import type { NextPoint } from './next-point'
import { countSets, hasSets, placedIn, slotsOf, type Placed, type SetId } from './weapon-sets'

const MOST_NAMES = 24

const HOW =
  'One normal point taken in a weapon set pays for one place in set 1 and one in set 2: never add the two sets together. A place left empty waits for a normal point; it is not a point left over. Points of a set only hang from common ones or from the same set, and count only while that set is in hand; the game swaps by itself with the skill. Both sets may use the same weapons. Explain it to the player in plain words, short, saying "set 1" and "set 2". In the game they pick Weapon Set I or II in the tree before taking the point. Never tell them to give back a point others hang from.'

const NOT_KNOWN =
  'the game does not tell in which set a point was taken: this follows the build. The file does not say which skill is of which set either: ask, never guess'

/** How many points each set has by the numbers of the player; null where they gave none. */
type ToldCounts = readonly [one: number | null, two: number | null]

/** The app took some points for others: then what it adds up is of nobody. */
const isOtherThan = (placed: Placed, [one, two]: ToldCounts): boolean => {
  const counts = countSets(placed)
  return (one ?? counts.one) !== counts.one || (two ?? counts.two) !== counts.two
}

/** The three groups of a tree by name, for the AI. `level` only of the player. */
export function setsSaid(
  tree: Poe2CompactTree,
  placed: Placed,
  level: number | null = null,
  /** What the player read in the game, where they did. */
  told: ToldCounts = [null, null]
): Record<string, unknown> {
  const counts = countSets(placed)
  const isOther = isOtherThan(placed, told)
  const slots = slotsOf(level, counts)
  const named = (set: 1 | 2): readonly string[] =>
    [...placed]
      .filter(([, of]) => of === set || of === 'both')
      .flatMap(([id]) => {
        const node = tree.nodes[String(id)]
        return node?.kind === 'notable' ? [node.name] : []
      })
      .toSorted()
      .slice(0, MOST_NAMES)
  return {
    ...(isOther ? {} : { commonPoints: counts.every }),
    set1: { points: told[0] ?? counts.one, notables: named(1) },
    set2: { points: told[1] ?? counts.two, notables: named(2) },
    ...(isOther ? {} : { normalPointsAllThisCosts: counts.points }),
    ...(slots === null ? {} : { placesInEachSetByNow: `about ${slots}` }),
    how: HOW,
    notKnown: NOT_KNOWN
  }
}

/** The same of the player. `isMadeUp`: what the app adds up of all their points is not theirs. */
export function inSetsSaid(
  path: SetPath,
  build: Poe2Build,
  tree: Poe2CompactTree,
  who: { readonly level: number | null }
): { readonly weaponSets: unknown; readonly isMadeUp: boolean } {
  const { placed, counts, isLost } = path
  const { level } = who
  const [one, two] = setsNow(path, build, who).sets
  const told: ToldCounts = [one.said ? one.has : null, two.said ? two.has : null]
  const isTooMany = level !== null && counts.points > mostEverAt(level)
  return {
    weaponSets: isLost ? LOST : setsSaid(tree, placed, level, told),
    isMadeUp: isLost || isTooMany || isOtherThan(placed, told)
  }
}

/** Those of a tree of the file; nothing for one without them. */
const setsOfFile = (tree: Poe2CompactTree, spec: Poe2TreeSpec): Record<string, unknown> =>
  hasSets(spec) ? { weaponSets: setsSaid(tree, placedIn(tree, spec)) } : {}

const setSaid = (set: SetId): string =>
  set === 0 ? 'both sets: a common point' : `weapon set ${set}`

/** What the file says of its tree beyond the names. */
export const ofFileSaid = (
  build: Poe2Build,
  tree: Poe2CompactTree,
  spec: Poe2TreeSpec
): Record<string, unknown> => ({
  ...ascendancySaid({ build, tree, taken: null }),
  ...setsOfFile(tree, spec)
})

/** In which set the next point goes, and what the same normal point puts in the other. */
export const nextPointSaid = (
  { point, to, set, also, isPaid }: NextPoint,
  gives: readonly string[],
  pointSaid: (id: number) => object
): Record<string, unknown> => ({
  ...pointSaid(point),
  gives,
  ...(to !== null && to !== point ? { onTheWayTo: pointSaid(to) } : {}),
  ...(set === undefined ? {} : { takenIn: setSaid(set) }),
  ...(also ? { withTheSamePoint: { ...pointSaid(also.id), takenIn: setSaid(also.set) } } : {}),
  ...(isPaid ? { costsNoPoint: 'if they followed the build so far' } : {})
})

/** `left`: only of a build with points of one set of weapons. */
export const noNextSaid = (left = 0): string =>
  left > 0
    ? 'none within reach: some point has to change weapon set first, or the build does not join it'
    : 'none: they have every point of it'
