import { ASCENDANCIES_BY_CLASS, type ClassNameId } from '../../../shared/poe2/class-names'
import type { LogEvent } from './log-lines'
import type { PassivePoint, PassivePoints } from './passive-points'

export type HistoryOf = {
  readonly characters: number
  readonly isSameClass?: boolean
  /** Other players reach levels beside the person. */
  readonly hasStrangers?: boolean
  /** A friend who plays along, of a class that begins at the same place, and levels up with them. */
  readonly hasFriend?: boolean
  /** Some are deleted and made again with the same name. */
  readonly isMadeAgain?: boolean
}

type Played = { name: string; className: ClassNameId; level: number; taken: Set<number> }

export type History = {
  readonly events: readonly LogEvent[]
  /** What was true right after each event. */
  readonly truths: readonly Played[]
}

/** The same numbers for the same seed, so that a failure can be seen again. */
function randomOf(seed: number): () => number {
  let state = seed
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state)
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32
  }
}

/** An invented life of a few characters, one step after another as the game allows them. */
export function inventHistory(points: PassivePoints, seed: number, of: HistoryOf): History {
  const random = randomOf(seed)
  const pick = <T>(all: readonly T[]): T | undefined => all[Math.floor(random() * all.length)]
  const logIds = new Map([...points.byLogId].map(([logId, { id }]) => [id, logId]))
  const starts = new Set(points.startOf.values())
  const classes = [...points.startOf.keys()]
  const pointOf = (id: number): PassivePoint => points.byId.get(id)!
  const one = pick(classes)!
  const events: LogEvent[] = []
  const truths: Played[] = []
  let time = Date.UTC(2026, 11, 1)

  const played = Array.from({ length: of.characters }, (_, at): Played => ({
    name: `mine-${at}`,
    className: of.isSameClass ? one : pick(classes)!,
    level: 1,
    taken: new Set()
  }))
  let now = played[0]!

  const at = (): string => {
    // Several in the same second, as when many points are spent at once.
    time += random() < 0.4 ? 0 : Math.ceil(random() * 60) * 1000
    return new Date(time).toISOString().slice(0, 19).replaceAll('-', '/').replace('T', ' ')
  }
  const write = (event: LogEvent): void => {
    events.push(event)
    truths.push({ ...now, taken: new Set(now.taken) })
  }
  const point = (id: number, taken: boolean): void => {
    now.taken[taken ? 'add' : 'delete'](id)
    write({ kind: 'point', at: at(), id: logIds.get(id)!, taken })
  }
  const reachedIn = (taken: ReadonlySet<number>): Set<number> => {
    const reached = new Set([points.startOf.get(now.className)!])
    for (const id of reached) {
      pointOf(id).near.forEach((next) => taken.has(next) && reached.add(next))
    }
    return reached
  }
  const take = (): void => {
    const next = [...reachedIn(now.taken)]
      .flatMap((id) => [...pointOf(id).near])
      .filter((id) => !now.taken.has(id) && !starts.has(id) && logIds.has(id))
    const id = pick(next.filter((other) => !pointOf(other).ascendancy))
    if (id !== undefined) {
      point(id, true)
    }
  }
  const giveBack = (): boolean => {
    const common = [...now.taken].filter((id) => !pointOf(id).ascendancy)
    const loose = common.filter((id) => {
      const rest = new Set(common.filter((other) => other !== id))
      return reachedIn(rest).size === rest.size + 1
    })
    const id = pick(loose)
    if (id !== undefined) {
      point(id, false)
    }
    return id !== undefined
  }
  const ascend = (): void => {
    const own: readonly ClassNameId[] = Object.hasOwn(ASCENDANCIES_BY_CLASS, now.className)
      ? ASCENDANCIES_BY_CLASS[now.className as keyof typeof ASCENDANCIES_BY_CLASS]
      : []
    const ascendancy = pick(own)
    const first = [...points.byId.values()].find(
      (other) =>
        ascendancy !== undefined &&
        other.ascendancy === ascendancy &&
        !other.isAscendancyStart &&
        logIds.has(other.id)
    )
    if (first && ![...now.taken].some((id) => pointOf(id).ascendancy)) {
      point(first.id, true)
    }
  }
  const beside = classes.filter(
    (other) => points.startOf.get(other) === points.startOf.get(now.className)
  )
  const friend = beside.at(seed % beside.length)!
  const enter = (): void => {
    // Opening the game takes a while.
    time += 5000
    write({ kind: 'entered', at: at() })
  }

  enter()
  for (let step = 0; step < 120; step += 1) {
    const chance = random()
    if (chance < 0.62) {
      now.level += 1
      write({
        kind: 'level',
        at: at(),
        who: now.name,
        className: now.className,
        level: now.level
      })
      if (of.hasFriend && random() < 0.8) {
        write({
          kind: 'level',
          at: at(),
          who: 'friend',
          className: friend,
          level: now.level
        })
      }
      for (let left = pick([0, 1, 1, 1, 1, 3])!; left > 0; left -= 1) {
        take()
      }
    } else if (chance < 0.7) {
      giveBack()
    } else if (chance < 0.72) {
      while (giveBack()) {
        // Everything is given back.
      }
    } else if (chance < 0.75 && now.level > 20) {
      ascend()
    } else if (chance < 0.83 && of.hasStrangers) {
      write({
        kind: 'level',
        at: at(),
        who: `stranger-${step}`,
        className: pick([now.className, ...classes])!,
        level: 2 + Math.floor(random() * 90)
      })
    } else if (chance < 0.9 && played.length > 1) {
      now = pick(played)!
      enter()
    } else if (chance < 0.93 && of.isMadeAgain) {
      now.level = 1
      now.taken.clear()
      enter()
    }
  }
  return { events, truths }
}
