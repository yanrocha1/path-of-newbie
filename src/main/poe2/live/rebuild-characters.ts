import type { AreaLine } from './area-lines'
import type { AtlasLine } from './atlas-lines'
import type { CampaignSign } from './campaign-signs'
import { Rebuild } from './character-rebuild'
import type { LiveMemory } from './live-memory'
import type { LogEvent } from './log-lines'
import type { PassivePoints } from './passive-points'
import type { LiveAnswers, Rebuilt } from './rebuilt'
import type { GainLine } from './set-gains'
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

/** An achievement is of the account: only the first time can be of who is played then. */
function firstOnes(signs: readonly CampaignSign[]): CampaignSign[] {
  const first = new Map<string, CampaignSign>()
  for (const sign of signs) {
    const key = 'n' in sign ? `${sign.is} ${sign.n}` : null
    if (key !== null && !first.has(key)) {
      first.set(key, sign)
    }
  }
  return signs.filter((sign) => !('n' in sign) || first.get(`${sign.is} ${sign.n}`) === sign)
}

/** Every character's points, from all the log ever said. It is done again from the beginning each
 *  time: a few thousand lines are nothing, and a later one may settle what an earlier left open. */
export function rebuildCharacters(
  events: readonly LogEvent[],
  points: PassivePoints,
  answers: LiveAnswers,
  areas: readonly AreaLine[] = [],
  atlas: readonly AtlasLine[] = [],
  signs: readonly CampaignSign[] = [],
  gains: readonly GainLine[] = []
): Rebuilt {
  const rebuild = new Rebuild(points, answers)
  const picks = picksInOrder(answers, events)
  // Each in the order of the log, which after the clock was put back is not that of the time.
  const waiting = [
    areas.map((line) => ({ at: line.at, tell: () => rebuild.aside(line) })),
    firstOnes(signs).map((line) => ({ at: line.at, tell: () => rebuild.aside(line) })),
    gains.map((line) => ({ at: line.at, tell: () => rebuild.gain(line) })),
    atlas.map((line) => ({ at: line.at, tell: () => rebuild.aside(line) }))
  ].map((lines) => ({ lines, next: 0 }))
  const walkTo = (at: string | null): void => {
    for (;;) {
      let first: (typeof waiting)[number] | undefined
      for (const one of waiting) {
        const line = one.lines[one.next]
        if (line && (!first || line.at < first.lines[first.next]!.at)) {
          first = one
        }
      }
      const line = first?.lines[first.next]
      if (!first || !line || (at !== null && line.at >= at)) {
        return
      }
      first.next += 1
      line.tell()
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
      rebuild.told(event.who)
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

export const rebuildKept = (kept: LiveMemory, points: PassivePoints): Rebuilt =>
  rebuildCharacters(
    kept.events,
    points,
    kept.answers,
    kept.areas,
    kept.atlas?.lines,
    kept.signs?.list,
    kept.gains
  )
