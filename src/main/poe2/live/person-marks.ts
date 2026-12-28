import type { Poe2Build } from '../../../shared/poe2/build'
import type { PointClick } from '../../../shared/poe2/live'
import type { LiveMemory } from './live-memory'
import { clicked, marksWithin, withMarks, type PointMark } from './marked-points'
import type { PassivePoints } from './passive-points'
import type { Rebuilt, RebuiltCharacter } from './rebuilt'
import { withoutRooms } from './rooms-of-sets'
import { countNow, treePointsOf, withSaid } from './said-count'
import { takenNow } from './shown-character'

/** What a click is made on: `read` is what the log alone tells. */
type On = {
  readonly read: Rebuilt
  readonly points: PassivePoints
  readonly build: Poe2Build | null
  readonly at: string
}

const oneIn = ({ characters }: Rebuilt, key: string): RebuiltCharacter | undefined =>
  characters.find((one) => one.key === key)

function marksOf(memory: LiveMemory, key: string, mine: readonly PointMark[]): LiveMemory {
  const { marks: before, ...rest } = memory
  const { [key]: _, ...others } = before ?? {}
  const marks = mine.length > 0 ? { ...others, [key]: mine } : others
  return Object.keys(marks).length > 0 ? { ...rest, marks } : rest
}

/** With the points of one click, or null when it changes nothing: it was of another character, or the
 *  same one twice. A number typed before goes along with it. */
export function afterClick(memory: LiveMemory, click: PointClick, on: On): LiveMemory | null {
  const { read, points, build, at } = on
  const bare = click.of === read.current ? oneIn(read, click.of) : undefined
  const before = bare && oneIn(withMarks(read, memory.marks, points), click.of)
  if (!bare || !before) {
    return null
  }
  const counts = memory.counts ?? {}
  const said = countNow(before, counts[click.of], points)
  const held = takenNow(before, points, build, said)
  if (!held) {
    return null
  }
  const has = new Set(held)
  const dropped = new Set(before.marked?.dropped)
  // With a number typed, the person may let go of a point nobody told of: one of those it stands for.
  const changed = [...new Set(click.points)].filter((id) => {
    if (!points.byId.has(id)) {
      return false
    }
    return click.taken ? !has.has(id) : has.has(id) || (said !== null && !dropped.has(id))
  })
  if (changed.length === 0) {
    return null
  }
  const mine = clicked(memory.marks?.[click.of] ?? [], bare, { ...click, points: changed })
  const next = marksOf(memory, click.of, mine)
  const after = oneIn(withMarks(read, next.marks, points), click.of)
  if (said === null && before.missing !== 'beginning') {
    const { [click.of]: _, ...others } = counts
    return { ...next, counts: others }
  }
  const counted = new Set(click.taken ? click.counted : [])
  const fresh = new Set(changed.filter((id) => !counted.has(id)))
  const others = held.filter((id) => !fresh.has(id))
  const by =
    treePointsOf({ taken: [...others, ...fresh] }, points) - treePointsOf({ taken: others }, points)
  const shown = said ?? treePointsOf({ taken: held }, points)
  const count = Math.max(0, click.taken ? shown + by : shown - by)
  return { ...next, counts: withSaid(counts, after, points, count, at) }
}

/** With the number the person typed: the marks that do not fit in it go. Null goes back to what the
 *  game told, without number nor marks, nor what they read of each set. */
export function afterNumber(
  memory: LiveMemory,
  count: number | null,
  { read, points, at }: Omit<On, 'build'>
): LiveMemory {
  const key = read.current
  const before = key === null ? undefined : oneIn(withMarks(read, memory.marks, points), key)
  const counts = memory.counts ?? {}
  if (key === null || !before) {
    return { ...memory, counts: withSaid(counts, undefined, points, count, at) }
  }
  const marks = memory.marks?.[key] ?? []
  const next = marksOf(
    memory,
    key,
    count === null ? [] : marksWithin(marks, count, before.taken, points)
  )
  const after = oneIn(withMarks(read, next.marks, points), key)
  const numbers = { ...next, counts: withSaid(counts, after, points, count, at) }
  return count === null ? withoutRooms(numbers, key) : numbers
}

/** What one click changed, to put it back. Lines the game wrote meanwhile still count. */
export function beforeClick(memory: LiveMemory, before: LiveMemory, key: string): LiveMemory {
  const next = marksOf(memory, key, before.marks?.[key] ?? [])
  const { [key]: _, ...others } = memory.counts ?? {}
  const said = before.counts?.[key]
  return { ...next, counts: said ? { ...others, [key]: said } : others }
}
