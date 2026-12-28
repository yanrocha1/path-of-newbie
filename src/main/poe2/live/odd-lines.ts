import type { LogEvent, OddLine } from './log-lines'
import type { PassivePoints } from './passive-points'

/** Points of the Atlas, whose names say so, also in a version of it the app does not have. */
const OF_THE_ATLAS = /^(?:atlas|(?:White|Yellow|Red)[A-Z]\w*(?:Notable|Multichoice|Small))/i
/** One may be of something else in the game; a few in a row are a tree the app does not have. */
const MANY = 3

/** Whether the game tells of levels or points in a way the app does not follow, until one it does. */
export class OddLines {
  private readonly odd = new Set<OddLine['of']>()
  private readonly ids = new Set<string>()

  /** `known`: what was read before these lines. */
  hear(
    lines: readonly (LogEvent | OddLine)[],
    { byLogId }: PassivePoints,
    known: readonly LogEvent[]
  ): void {
    if (lines.length === 0) {
      return
    }
    const levels = new Map<string, number>()
    known.forEach((event) => event.kind === 'level' && levels.set(event.who, event.level))
    for (const line of lines) {
      if (line.kind === 'level') {
        levels.set(line.who, line.level)
      }
      if (line.kind === 'odd') {
        // Another sentence of the game may have a class and a number: the next level is no accident.
        const isNews =
          line.of === 'point' || !line.isKnownClass || levels.get(line.who) === line.level - 1
        if (isNews) {
          this.odd.add(line.of)
        }
      } else if (line.kind === 'entered') {
        this.ids.clear()
      } else if (line.kind === 'level') {
        this.odd.delete('level')
      } else if (byLogId.has(line.id)) {
        this.odd.delete('point')
        this.ids.clear()
      } else if (!OF_THE_ATLAS.test(line.id) && this.ids.add(line.id).size >= MANY) {
        this.odd.add('point')
      }
    }
  }

  get any(): boolean {
    return this.odd.size > 0
  }

  forget(): void {
    this.odd.clear()
    this.ids.clear()
  }
}
