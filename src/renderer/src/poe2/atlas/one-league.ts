import { connectedPoints, isAtlasPoint, type AtlasGraph } from '../../../../shared/poe2/atlas'
import type { AtlasHeard } from '../../../../shared/poe2/live'

// The characters of one league have one Atlas. The game never says who is in which league, so it is read
// from the points: nobody takes one that is already taken, and none is taken away from the others.

type Lines = readonly AtlasHeard[]

const isSame = (one: AtlasHeard, other: AtlasHeard): boolean =>
  one.tree === other.tree && one.point === other.point
const isBetween = ({ at }: AtlasHeard, one: AtlasHeard, other: AtlasHeard): boolean =>
  (one.at <= at && at <= other.at) || (other.at <= at && at <= one.at)

/** Whether one took a point that these had, and none of them gave it back in between. */
export function hasTakenAgain(who: string, group: readonly string[], lines: Lines): boolean {
  const all = lines.filter((line) => line.who === who || group.includes(line.who ?? ''))
  const taken = all.filter((line) => line.taken)
  return taken.some(
    (line) =>
      line.who === who &&
      taken.some(
        (other) =>
          other.who !== who &&
          isSame(line, other) &&
          !all.some((back) => !back.taken && isSame(back, line) && isBetween(back, line, other))
      )
  )
}

/** Those who may share an Atlas with the first of them. `sure`: the person said that these do. */
export function ofOneLeague(
  players: readonly string[],
  lines: Lines,
  sure: readonly string[] = []
): readonly string[] {
  const kept = [...sure]
  for (const who of players) {
    if (!kept.includes(who) && !hasTakenAgain(who, kept, lines)) {
      kept.push(who)
    }
  }
  return kept
}

type Held = ReadonlyMap<string, ReadonlySet<number>>

/** The points of each tree that these have now. Null among them: the lines of nobody known. */
export function heldBy(who: readonly (string | null)[], lines: Lines): Held {
  const held = new Map<string, Set<number>>()
  for (const line of lines) {
    if (who.includes(line.who)) {
      const own = held.get(line.tree) ?? new Set<number>()
      held.set(line.tree, own)
      if (line.taken) {
        own.add(line.point)
      } else {
        own.delete(line.point)
      }
    }
  }
  return held
}

/** The points that a path of `all` ties to the start. The game writes nothing of the points it gives, so
 *  they never cut a path. */
function tiedIn(tree: AtlasGraph, all: Held): ReadonlySet<number> {
  const free = Object.values(tree.nodes).flatMap(({ id, point }) => (point === 'free' ? [id] : []))
  return new Set(connectedPoints(tree, [...(all.get(tree.id) ?? []), ...free]))
}

/** How many of these points no path of `all` ties to the start. */
function looseIn(trees: readonly AtlasGraph[], points: Held, all: Held): number {
  return trees.reduce((loose, tree) => {
    const own = [...(points.get(tree.id) ?? [])].filter(
      (id) => isAtlasPoint(tree, id) && !tree.starts.includes(id)
    )
    const tied = tiedIn(tree, all)
    return loose + own.filter((id) => !tied.has(id)).length
  }, 0)
}

type Players = readonly (string | null)[]

/** Whether one of these points, which their own do not tie to the start, was tied by those of `all` when it
 *  was taken. A way the others took later explains nothing: the log of these may be cut, and the others be
 *  of a newer league. Only the last time each point was taken is known: one given back before that was
 *  already there. */
function tookThrough(
  trees: readonly AtlasGraph[],
  lines: Lines,
  these: Players,
  all: Players
): boolean {
  const theirs = heldBy(these, lines)
  return trees.some((tree) => {
    const own = lines.filter((line) => line.tree === tree.id && all.includes(line.who))
    const tied = tiedIn(tree, theirs)
    const isLoose = ({ who, point, taken }: AtlasHeard): boolean =>
      taken && these.includes(who) && isAtlasPoint(tree, point) && !tied.has(point)
    const seen = new Set<string>()
    const held = new Set<number>()
    for (const { who, point, taken } of own) {
      if (!taken && !seen.has(`${who} ${point}`)) {
        held.add(point)
      }
      seen.add(`${who} ${point}`)
    }
    return own.some((line) => {
      if (line.taken) {
        held.add(line.point)
      } else {
        held.delete(line.point)
      }
      return isLoose(line) && tiedIn(tree, new Map([[tree.id, held]])).has(line.point)
    })
  })
}

/** Of `others`, the ones without whose points these, or theirs without these, do not reach the start.
 *  One when one is enough. `nobody`: a line of nobody known can only be of one of them all. */
export function partnersOf(
  trees: readonly AtlasGraph[],
  lines: Lines,
  mine: readonly string[],
  others: readonly string[],
  nobody: (group: readonly string[]) => readonly null[]
): readonly string[] {
  const isTiedBy = (who: readonly string[]): boolean => {
    const unknown = nobody([...mine, ...who])
    const both = [...mine, ...who, ...unknown]
    const all = heldBy(both, lines)
    return [mine, who].some((side) => {
      const these = [...side, ...unknown]
      const own = heldBy(these, lines)
      return (
        looseIn(trees, own, own) > 0 &&
        looseIn(trees, own, all) === 0 &&
        tookThrough(trees, lines, these, both)
      )
    })
  }
  const able = others.filter((who) => !hasTakenAgain(who, mine, lines))
  const only = able.find((who) => isTiedBy([who]))
  if (only !== undefined) {
    return [only]
  }
  let needed = ofOneLeague(able, lines)
  if (needed.length === 0 || !isTiedBy(needed)) {
    return []
  }
  for (const who of needed.toReversed()) {
    const without = needed.filter((one) => one !== who)
    needed = without.length > 0 && isTiedBy(without) ? without : needed
  }
  return needed
}
