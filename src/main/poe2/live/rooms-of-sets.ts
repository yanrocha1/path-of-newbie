import type { RoomSaid } from '../../../shared/poe2/live'
import {
  roomsSince,
  withRoom,
  type KeptRooms,
  type SaidRooms
} from '../../../shared/poe2/live/said-rooms'
import type { LiveMemory } from './live-memory'
import { withMarks } from './marked-points'
import type { PassivePoints } from './passive-points'
import type { Rebuilt, RebuiltCharacter } from './rebuilt'

export function withoutRooms(memory: LiveMemory, key: string): LiveMemory {
  const { rooms, ...rest } = memory
  const { [key]: _, ...others } = rooms ?? {}
  return Object.keys(others).length > 0 ? { ...rest, rooms: others } : rest
}

/** With how many points the person read in the game that a set still takes, or without it. Null when
 *  another character is shown by then. */
export function afterRoom(
  memory: LiveMemory,
  { of, set, open }: RoomSaid,
  {
    read,
    points,
    at
  }: {
    readonly read: Rebuilt
    readonly points: PassivePoints
    readonly at: string
  }
): LiveMemory | null {
  const now =
    of === read.current
      ? withMarks(read, memory.marks, points).characters.find(({ key }) => key === of)
      : undefined
  if (!now) {
    return null
  }
  const mine = withRoom(
    memory.rooms?.[of],
    set,
    open === null
      ? null
      : { at, open, has: now.taken, ...(now.gone.length > 0 && { gone: now.gone }) }
  )
  const bare = withoutRooms(memory, of)
  return mine ? { ...bare, rooms: { ...bare.rooms, [of]: mine } } : bare
}

/** What they read of each set, with the points that changed since. A line from before, read only now, was
 *  already in the number. */
export function roomsOf(
  { taken, gone, moves, marked }: RebuiltCharacter,
  rooms: KeptRooms | undefined
): SaidRooms | undefined {
  const byHand = new Set([...(marked?.taken ?? []), ...(marked?.dropped ?? [])])
  return roomsSince(rooms, {
    taken,
    gone,
    wasThen: (id, { at }) => {
      const last = moves.findLast((one) => one.id === id)
      return !byHand.has(id) && last !== undefined && last.at <= at
    }
  })
}
