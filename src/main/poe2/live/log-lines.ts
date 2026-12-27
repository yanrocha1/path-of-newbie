import { gameClassId } from '../../../shared/poe2/live/game-class-names'
import type { ClassNameId } from '../../../shared/poe2/class-names'
import { areaOf, type AreaLine } from './area-lines'

/** All that is ever taken out of the game's log. */
export type LogEvent =
  /** Somebody reached a level: the person's character, or one of another player near it. `who` is
   *  not a name, only what tells one from another. */
  | {
      readonly kind: 'level'
      readonly at: string
      readonly who: string
      readonly className: ClassNameId
      readonly level: number
    }
  /** A point taken or given back, by the game's own id for it. */
  | {
      readonly kind: 'point'
      readonly at: string
      readonly id: string
      readonly taken: boolean
    }
  /** The game was opened or logged in: from here on it may be another character. */
  | { readonly kind: 'entered'; readonly at: string }

/** Somebody died: `who` is not a name either. It only serves to tell whether it was the person's
 *  character, and is never kept. */
export type DeathLine = { readonly kind: 'death'; readonly at: string; readonly who: string }

/** A line that seems to tell a level or a point in words the app does not know: a language of the game
 *  it has not learned, or a sentence the game changed. */
export type OddLine = { readonly kind: 'odd'; readonly at: string } & (
  | {
      readonly of: 'level'
      readonly who: string
      readonly level: number
      /** The game wrote the class in words the app knows, so it may be quite another sentence. */
      readonly isKnownClass: boolean
    }
  | { readonly of: 'point' }
)

/** Where the person went. Never among the events, which an older version of the app would refuse. */
export type AreaNote = { readonly kind: 'area' } & AreaLine

/** Only a real line break begins a line: other marks that JavaScript also takes for one can be typed. */
export const START = String.raw`(?:^\uFEFF?|\n)(\d{4}/\d\d/\d\d \d\d:\d\d:\d\d) `
export const TAG = String.raw`\d+ [0-9a-f]+ \[\w+ Client \d+\] `

/** The line has to be exactly one of these from its first letter. What people write begins with their
 *  name or with a channel's mark, so nobody can write one of these in the chat. The level's sentence
 *  is written in the language of the game, and the line itself says which: the person may change it
 *  halfway through the file. The points and the openings are the program's own notes, the same in
 *  any language. */
const WANTED = new RegExp(
  [
    `${START}(?:${TAG}(?:`,
    String.raw`Successfully (un)?allocated passive skill id: ([\w-]{1,80}), name: [^\n]*`,
    String.raw`|: (\S{1,60}) \(([^()\n]{2,40})\) (?:is now level|chegou ao nível) (\d{1,3})[.!]?`,
    String.raw`|(Async connecting to )[^\n]*`,
    // Never what people write: no name and no channel's mark comes before these.
    String.raw`|: (\S{1,60}) \(([^()\n]{2,40})\) [^\n]{0,60}?(?<![+\d])(\d{1,3})(?![\d%])[^\d\n]{0,20}`,
    String.raw`|\p{L}[^:\n]{0,80}\bid\W{1,3}([\w-]{1,80})[^\n]*`,
    // The game's own code of the place, the same in any language.
    String.raw`|Generating level (\d{1,3}) area "(\w{1,60})" with seed \d+`,
    // The whole sentence and nothing else: who or what did it, or a place, is never read.
    String.raw`|: ([^\s:()]{1,60}) (?:has been slain|morreu)\.`,
    String.raw`)|(\*+ LOG FILE OPENING \*+))(?=\r?\n)`
  ].join(''),
  'gu'
)

const HIGHEST_LEVEL = 100
const isLevel = (value: number): boolean => value > 0 && value <= HIGHEST_LEVEL

/** Whole lines in, only the wanted events out. `whoIs` turns a name into something that is not one. */
export function readLogLines(
  text: string,
  whoIs: (name: string) => string,
  isPoint: (id: string) => boolean = () => false
): (LogEvent | OddLine | DeathLine | AreaNote)[] {
  const events: (LogEvent | OddLine | DeathLine | AreaNote)[] = []
  for (const line of text.matchAll(WANTED)) {
    const [, at = '', given, id, name, className, level, , ...rest] = line
    const [oddName = '', oddClass = '', oddLevel, oddPoint, areaLevel, area, dead] = rest
    if (area) {
      const place = areaOf(area, Number(areaLevel), at)
      if (place) {
        events.push({ kind: 'area', ...place })
      }
    } else if (dead) {
      events.push({ kind: 'death', at, who: whoIs(dead) })
    } else if (oddPoint) {
      if (isPoint(oddPoint)) {
        events.push({ kind: 'odd', at, of: 'point' })
      }
    } else if (oddLevel) {
      if (isLevel(Number(oddLevel))) {
        const isKnownClass = gameClassId(oddClass) !== null
        const reached = Number(oddLevel)
        events.push({
          kind: 'odd',
          at,
          of: 'level',
          who: whoIs(oddName),
          level: reached,
          isKnownClass
        })
      }
    } else if (id) {
      events.push({ kind: 'point', at, id, taken: !given })
    } else if (name && className) {
      const known = gameClassId(className)
      const reached = Number(level)
      if (isLevel(reached)) {
        events.push(
          known
            ? { kind: 'level', at, who: whoIs(name), className: known, level: reached }
            : {
                kind: 'odd',
                at,
                of: 'level',
                who: whoIs(name),
                level: reached,
                isKnownClass: false
              }
        )
      }
    } else {
      events.push({ kind: 'entered', at })
    }
  }
  return events
}
