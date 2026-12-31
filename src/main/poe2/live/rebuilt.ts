import type { ClassNameId } from '../../../shared/poe2/class-names'
import type { EnteredAt } from '../../../shared/poe2/live/entered-at'
import type { AreaLine } from './area-lines'
import type { AtlasLine } from './atlas-lines'
import type { PointMove } from './character-thread'
import type { Reached } from './reached'

/** What the person said when the log could not tell. */
export type LiveAnswers = {
  /** By where the doubt began: the character's key. */
  readonly characters: Readonly<Record<string, string>>
  /** By character: which of those who reached a level it is. */
  readonly owners: Readonly<Record<string, string>>
}

/** What the person marked by a click, on top of what the log told: `taken` and `gone` have it already. */
export type MarkedPoints = {
  readonly taken: readonly number[]
  /** The last one first. */
  readonly dropped: readonly number[]
  /** How many tree points the log alone tells. */
  readonly read: number
}

export type RebuiltCharacter = {
  readonly key: string
  readonly className: ClassNameId | null
  readonly level: number | null
  readonly taken: readonly number[]
  /** Given back without having been seen taken: only in a character the log tells in part. */
  readonly gone: readonly number[]
  /** Each line of its points: one tree point more, one less, or none when the number stayed. */
  readonly moves: readonly PointMove[]
  /** What the log does not tell of this one: the first points, or some in between. */
  readonly missing: 'beginning' | 'middle' | null
  /** The level they were when each point went in. */
  readonly enteredAt?: EnteredAt
  /** When the points spent last went down against their levels. */
  readonly fell?: string
  /** The log tells every level of theirs. */
  readonly isFollowed?: boolean
  readonly marked?: MarkedPoints
  /** Of its last line. */
  readonly at: string
}

export type LiveDoubt = {
  readonly about: keyof LiveAnswers
  /** The game was opened and a point came that does not go with who was there: the first of the
   *  options. Until the person answers, nothing changes. */
  readonly isSwitch: boolean
  readonly id: string
  readonly options: readonly {
    readonly key: string
    readonly className: ClassNameId | null
    readonly level: number | null
    readonly points: number | null
  }[]
}

export type Rebuilt = {
  readonly characters: readonly RebuiltCharacter[]
  /** The one played last. */
  readonly current: string | null
  /** By character: who it surely is among those the log names. */
  readonly owners: ReadonlyMap<string, string>
  /** What the person's own choice of character is kept under, until the log says otherwise. */
  readonly now: string | null
  /** False from when the game is opened until it, or the person, tells which one is played. */
  readonly isToldNow: boolean
  /** When the game was last opened. */
  readonly opened: string | null
  readonly doubt: LiveDoubt | null
  /** By character: those the areas or the rewards of the log told of. */
  readonly reached: ReadonlyMap<string, Reached>
  /** By character: how many points for each set of weapons the campaign gave, where the log tells all. */
  readonly setsGiven: ReadonlyMap<string, number>
  /** The areas that took somebody further. */
  readonly usefulAreas: ReadonlySet<AreaLine>
  /** The points of the Atlas in the order of the log; `who` is null when it never told whose. */
  readonly atlas: readonly { readonly line: AtlasLine; readonly who: string | null }[]
  /** Where a reward of points is, and somebody the log does not tell went to. */
  readonly lostPlaces: ReadonlySet<string>
  /** Of those who reached a level, the ones that may be the person: the rest need not be kept. */
  readonly people: ReadonlySet<string>
  /** Who the one played last is among those the log names; null while that is not sure. */
  readonly owner: {
    readonly who: string
    readonly levelAt: string
    /** False when it is only the one person a log without its beginning names: it may be a friend. */
    readonly isSure: boolean
  } | null
}
