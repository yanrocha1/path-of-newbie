import type { EnteredAt } from './entered-at'
import type { SaidRooms } from './said-rooms'

/** The only way in for how the person's character is right now, whoever tells of it. A missing part
 *  is not known: never a guess. */
export type Poe2LiveCharacter = {
  readonly level: number | null
  /** Numbers of the tree's points the person already has, the ascendancy's among them; null when
   *  that is not known. */
  readonly taken: readonly number[] | null
  readonly source: 'game-log' | 'build-file' | 'by-hand'
  readonly at: string | null
  /** How many tree points the person said to have, with what the game told after that. It never takes
   *  one of `taken` away: which the others are is not known. Missing while they said none. */
  readonly said?: number
  /** How many points the game still lets them put in each set of weapons, as they read it there, with
   *  what changed since. Missing while they said none. */
  readonly rooms?: SaidRooms
  /** How many points the campaign gave them for each set of weapons, read whole in the game's log.
   *  Missing while the log does not tell all of it. */
  readonly setPlaces?: number
  /** By all the points the log told, both sets have no place left. */
  readonly setsFull?: true
  /** The level they were when each point went in, where the game's log tells it. Only for a build with
   *  points of one set of weapons. */
  readonly enteredAt?: EnteredAt
  /** What the person marked with a click, already in `taken`. Missing while they marked none. */
  readonly marked?: {
    readonly taken: readonly number[]
    /** Marked as not taken, the last one first: the next to take again. */
    readonly dropped: readonly number[]
    /** How many tree points the game alone told of. */
    readonly read: number
  }
  /** Their class begins in another place of the tree: this build has no way for them. */
  readonly elsewhere?: true
}
