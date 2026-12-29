import { jewelsOf, type WornPiece } from '../../../shared/poe2/live'
import { mostShownAt } from '../../../shared/poe2/live/level-points'
import type { PassivePoints } from './passive-points'

/** A jewel that holds points no path reaches: a hole in the tree is then no sign of a lost one. */
const HOLDS_FAR = /without being connected|sem estar conectad/i

/** A point the game's log lost leaves a hole, and the engine drops all that comes after it. Nobody gets
 *  past a point they do not have, so the hole is closed by the shortest way. Null `level`: not known. */
export function wholeTree(
  taken: readonly number[],
  starts: readonly number[],
  { byId }: PassivePoints,
  level: number | null,
  pieces: readonly WornPiece[] = []
): readonly number[] {
  if (jewelsOf(pieces).some(({ text }) => HOLDS_FAR.test(text))) {
    return []
  }
  const wanted = new Set(
    taken.filter((id) => {
      const point = byId.get(id)
      return point && !point.ascendancy && !point.isReward
    })
  )
  const held = new Set(starts.filter((id) => byId.has(id)))
  if (held.size === 0) {
    return []
  }
  const spread = (from: readonly number[]): void => {
    const open = [...from]
    for (const id of open) {
      for (const next of byId.get(id)?.near ?? []) {
        if (wanted.has(next) && !held.has(next)) {
          held.add(next)
          open.push(next)
        }
      }
    }
  }
  spread([...held])
  const spent = [...wanted].filter((id) => !starts.includes(id)).length
  let left = Math.max(0, mostShownAt(level ?? 100) - spent)
  const added: number[] = []
  while ([...wanted].some((id) => !held.has(id))) {
    const way = shortestWay(held, wanted, byId)
    if (!way || way.length > left) {
      break
    }
    left -= way.length
    added.push(...way)
    way.forEach((id) => held.add(id))
    spread(way)
  }
  return added
}

function shortestWay(
  held: ReadonlySet<number>,
  wanted: ReadonlySet<number>,
  byId: PassivePoints['byId']
): readonly number[] | null {
  const from = new Map<number, number | null>([...held].map((id) => [id, null]))
  for (const [id] of from) {
    for (const next of byId.get(id)?.near ?? []) {
      const point = byId.get(next)
      if (!point || from.has(next) || point.ascendancy || point.isReward) {
        continue
      }
      from.set(next, id)
      if (wanted.has(next)) {
        const way: number[] = []
        for (let at: number | null | undefined = id; at && !held.has(at); at = from.get(at)) {
          way.push(at)
        }
        return way.toReversed()
      }
    }
  }
  return null
}
