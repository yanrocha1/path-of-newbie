import { connectedPoints, type AtlasPackageTree } from '../../../../shared/poe2/atlas'
import type { AtlasHeard } from '../../../../shared/poe2/live'

// The characters of one account have one Atlas in each league. The game never says who is in which
// league, so all of them are taken for one until the points show that they are not: nobody takes a point
// that is already taken.

type Lines = readonly AtlasHeard[]

/** Whether one took a point that another of these had, and nobody gave it back after the first time. Only
 *  the last time each one gave it back is known, so it may be after both. */
function hasTakenAgain(who: string, group: readonly string[], lines: Lines): boolean {
  const isSame = (one: AtlasHeard, other: AtlasHeard): boolean =>
    one.tree === other.tree && one.point === other.point
  return lines.some(
    (line) =>
      line.taken &&
      line.who === who &&
      lines.some(
        (other) =>
          other.taken &&
          isSame(line, other) &&
          // At the same moment it is one line, of a character the app knew by another key.
          other.at !== line.at &&
          group.includes(other.who ?? '') &&
          !lines.some(
            (back) =>
              !back.taken && isSame(back, line) && (back.at >= line.at || back.at >= other.at)
          )
      )
  )
}

/** Whether a point of one reaches the start of its tree only through points another had before it. Then it
 *  is one Atlas, whatever the log lost. */
function leansOn(
  who: string,
  other: string,
  lines: Lines,
  trees: readonly AtlasPackageTree[],
  friends: readonly string[]
): boolean {
  return trees.some((tree) => {
    const taken = lines.filter((line) => line.taken && line.tree === tree.id)
    const theirs = taken.filter((line) => line.who === who)
    // One of nobody known may be of this one too.
    const mine = [
      ...Object.values(tree.nodes).flatMap(({ id, point }) => (point === 'free' ? [id] : [])),
      ...taken.flatMap((line) =>
        line.who === who || line.who === null || friends.includes(line.who) ? [line.point] : []
      )
    ]
    const tied = new Set(theirs.length > 0 ? connectedPoints(tree, mine) : [])
    return theirs.some(({ point, at }) => {
      const before = taken.filter((line) => line.who === other && line.at < at)
      const all = [...mine, ...before.map((line) => line.point)]
      return !tied.has(point) && connectedPoints(tree, all).includes(point)
    })
  })
}

type Apart = Readonly<Record<string, readonly string[]>>

/** `apart` with whoever the points show to be apart; the same one when it was all there. */
export function withProven(
  apart: Apart | undefined,
  league: readonly string[],
  strangers: readonly string[],
  lines: Lines
): Apart | undefined {
  const more = strangers.flatMap((who): [string, readonly string[]][] => {
    const known = apart?.[who] ?? []
    const found = league.filter(
      (one) =>
        !known.includes(one) &&
        (hasTakenAgain(who, [one], lines) || hasTakenAgain(one, [who], lines))
    )
    return found.length > 0 ? [[who, [...known, ...found]]] : []
  })
  return more.length > 0 ? { ...apart, ...Object.fromEntries(more) } : apart
}

/** Longer than anybody stays away from a league they still play. */
const LONG_MS = 30 * 24 * 60 * 60 * 1000

/** How long between the points of these and of those; none when either has no point. */
function gapOf(these: readonly string[], those: readonly string[], lines: Lines): number {
  const [one, other] = [these, those].map((who) =>
    lines.flatMap((line) => (who.includes(line.who ?? '') ? [Date.parse(line.at)] : []))
  )
  return one!.length === 0 || other!.length === 0
    ? 0
    : Math.max(0, Math.min(...one!) - Math.max(...other!), Math.min(...other!) - Math.max(...one!))
}

/** Those who have the Atlas of the first ones, who surely do. `isApart`: the person said that two do not. */
export function leagueOf(
  sure: readonly string[],
  others: readonly string[],
  lines: Lines,
  isApart: (one: string, other: string) => boolean,
  trees: readonly AtlasPackageTree[]
): readonly string[] {
  const every = [...new Set([...sure, ...others])]
  // Whoever has no point again with one of them may have the same Atlas as that one.
  const friendsOf = (one: string, other: string): readonly string[] =>
    every.filter(
      (who) =>
        who !== one &&
        who !== other &&
        !isApart(one, who) &&
        !hasTakenAgain(who, [one], lines) &&
        !hasTakenAgain(one, [who], lines)
    )
  const isTied = (one: string, other: string): boolean =>
    leansOn(one, other, lines, trees, friendsOf(one, other)) ||
    leansOn(other, one, lines, trees, friendsOf(other, one))
  const league = [...sure]
  const strangers: string[] = []
  for (const who of others.filter((one) => !sure.includes(one))) {
    const isOther = league.some(
      (one) => isApart(one, who) || (hasTakenAgain(who, [one], lines) && !isTied(who, one))
    )
    ;(isOther ? strangers : league).push(who)
  }
  // Nothing tells these from the ones here, but they played with somebody of an earlier league.
  const isOfEarlier = (who: string): boolean => {
    const gap = gapOf([who], sure, lines)
    return (
      gap > LONG_MS &&
      strangers.some(
        (one) => gapOf([who], [one], lines) < gap && !hasTakenAgain(who, [one], lines)
      ) &&
      !sure.some((one) => isTied(who, one))
    )
  }
  return league.filter((who) => sure.includes(who) || !isOfEarlier(who))
}
