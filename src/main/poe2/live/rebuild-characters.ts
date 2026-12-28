import type { AreaLine } from './area-lines'
import type { AtlasLine } from './atlas-lines'
import { Rebuild } from './character-rebuild'
import type { LogEvent } from './log-lines'
import type { PassivePoints } from './passive-points'
import type { LiveAnswers, Rebuilt } from './rebuilt'
import { picksOf } from './told-characters'

type Pick = ReturnType<typeof picksOf>[number]

/** Each choice right after the line it was made on: once the clock is put back, the time alone would
 *  leave it after all the game told since. */
function picksInOrder(
  answers: LiveAnswers,
  events: readonly LogEvent[]
): (Pick & { to: number })[] {
  const placeOf = (at: string): number => {
    const line = events.findLastIndex((event) => event.at === at)
    const later = line === -1 ? events.findIndex((event) => event.at > at) : line + 1
    return later === -1 ? events.length : later
  }
  return picksOf(answers)
    .map((one) => ({ ...one, to: placeOf(one.at) }))
    .toSorted((a, b) => a.to - b.to)
}

/** Every character's points, from all the log ever said. It is done again from the beginning each
 *  time: a few thousand lines are nothing, and a later one may settle what an earlier left open. */
export function rebuildCharacters(
  events: readonly LogEvent[],
  points: PassivePoints,
  answers: LiveAnswers,
  areas: readonly AreaLine[] = [],
  atlas: readonly AtlasLine[] = []
): Rebuilt {
  const rebuild = new Rebuild(points, answers)
  const picks = picksInOrder(answers, events)
  const waiting = { areas: 0, atlas: 0 }
  const walkTo = (at: string | null): void => {
    for (;;) {
      const [area, point] = [areas[waiting.areas], atlas[waiting.atlas]]
      const next = point && (!area || point.at < area.at) ? point : area
      if (!next || (at !== null && next.at >= at)) {
        return
      }
      waiting[next === point ? 'atlas' : 'areas'] += 1
      rebuild.aside(next)
    }
  }
  for (const [place, event] of events.entries()) {
    while (picks[0] && picks[0].to <= place) {
      walkTo(picks[0].at)
      rebuild.pick(picks.shift()!.key)
    }
    walkTo(event.at)
    if (event.kind === 'entered') {
      rebuild.entered(event.at)
    } else if (event.kind === 'level') {
      rebuild.level(event, event.at)
      rebuild.told()
    } else {
      const point = points.byLogId.get(event.id)
      if (point?.isReward) {
        rebuild.aside({ reward: event.id, taken: event.taken })
      } else if (point) {
        rebuild.point({ at: event.at, taken: event.taken, point })
        rebuild.told()
      }
    }
  }
  for (const { key, at } of picks) {
    walkTo(at)
    rebuild.pick(key)
  }
  walkTo(null)
  return rebuild.result(atlas)
}
