import {
  backInOrder,
  fallsWith,
  isSafe,
  costWith,
  putInOrder,
  wayThrough,
  type PointStep,
  type Room
} from './set-order'
import {
  asHeld,
  countSets,
  keyOf,
  MOST_SLOTS,
  put,
  toGiveBack,
  toPut,
  without,
  type Ground,
  type Placed,
  type PointIn
} from './weapon-sets'

export type TreeMove = {
  readonly back: readonly PointIn[]
  /** Points put before the rest can go: they hold what was hanging from it. */
  readonly bridge: readonly PointStep[]
}

export type TreeChange = {
  /** In turns: what to give back, then what to put before the next ones can go. Mostly a single one. */
  readonly turns: readonly TreeMove[]
  /** Given back only for a while, because too few points were free to go around. */
  readonly again: readonly PointIn[]
  /** What the points they have now pay, and what waits for the next levels. */
  readonly now: readonly PointStep[]
  readonly later: readonly PointStep[]
}

/** How many more points each set takes after this change. */
const roomAfter = (from: Placed, now: Placed, [one, two]: Room): Room => {
  const [had, has] = [countSets(from), countSets(now)]
  return [one + had.one - has.one, two + had.two - has.two]
}

/** By the places of the game, where nobody told a number. */
function roomIn(from: Placed): Room {
  const { one, two } = countSets(from)
  return [Math.max(0, MOST_SLOTS - one), Math.max(0, MOST_SLOTS - two)]
}

/** From one tree to another without ever leaving a point loose nor using more points than there are. */
export function changeTree(
  ground: Ground,
  from: Placed,
  target: Placed,
  /** Points they have and did not spend. */
  free = 0,
  order: Parameters<typeof putInOrder>[3] & {
    /** Puts the new ones in the order of the build. */
    readonly sort?: (all: readonly PointIn[]) => readonly PointIn[]
  } = {}
): TreeChange {
  const { sort = (all) => all, room, ...rest } = order
  const open = room ?? roomIn(from)
  const fits = (after: Placed): boolean => roomAfter(from, after, open).every((left) => left >= 0)
  const to = asHeld(ground, from, target)
  const most = costWith(from, order.lead) + free
  let now = from
  let back = [...toGiveBack(from, to)]
  let more = [...toPut(from, to)]
  const again: PointIn[] = []
  const turns: { back: PointIn[]; bridge: PointStep[] }[] = [{ back: [], bridge: [] }]
  const giveBack = (one: PointIn): void => {
    now = without(now, one)
    const last = turns.at(-1)!
    if (last.bridge.length > 0) {
      turns.push({ back: [one], bridge: [] })
    } else {
      last.back.push(one)
    }
  }
  while (back.length > 0) {
    const safe = back.find((one) => isSafe(ground, now, one))
    if (safe) {
      back = back.filter((one) => one !== safe)
      giveBack(safe)
      continue
    }
    const hanging = back
      .map((one) => ({
        one,
        falls: fallsWith(ground, now, one)
      }))
      .toSorted((a, b) => a.falls.length - b.falls.length)
    const { one: bridge, falls } = hanging[0]!
    const isFalling = new Set(falls.map(keyOf))
    // A point that changes set has to come out before it goes in the other.
    // One that already came out for a while is no way around: it would come out and go in forever.
    const ahead = more.filter((one) => {
      const { id, set } = one
      const held = now.get(id)
      return !again.includes(one) && (held === undefined || (held !== 0 && set !== 0))
    })
    const around = wayThrough(ground, without(now, bridge), [...ahead, ...falls], (one) =>
      isFalling.has(keyOf(one))
    )?.filter((one) => !isFalling.has(keyOf(one)))
    const steps =
      around && around.length > 0 ? putInOrder(ground, now, around, { isOrdered: true }) : []
    const cost = costWith(around?.reduce(put, now) ?? now, order.lead)
    if (steps.length > 0 && cost <= most && fits(around?.reduce(put, now) ?? now)) {
      now = around!.reduce(put, now)
      more = more.filter((one) => !around!.includes(one))
      turns.at(-1)!.bridge.push(...steps)
      continue
    }
    for (const one of backInOrder(ground, now, falls)) {
      if (back.includes(one) || back.some((other) => keyOf(other) === keyOf(one))) {
        back = back.filter((other) => keyOf(other) !== keyOf(one))
      } else {
        again.push(one)
        more.push(one)
      }
      giveBack(one)
    }
  }
  let spent = costWith(now, order.lead)
  const affordable: PointStep[] = []
  const later: PointStep[] = []
  const puts = putInOrder(ground, now, sort(more), {
    ...rest,
    ...(room && { room: roomAfter(from, now, room) })
  })
  for (const step of puts) {
    spent += step.points
    ;(spent <= most && later.length === 0 && !step.isShut ? affordable : later).push(step)
  }
  return {
    turns: turns.filter((one) => one.back.length + one.bridge.length > 0),
    again,
    now: affordable,
    later
  }
}
