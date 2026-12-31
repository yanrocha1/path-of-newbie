import type { Poe2Build, Poe2KeptBuild } from '../../../shared/poe2/build'
import type { LiveAnswer, LiveState, PointClick, RoomSaid } from '../../../shared/poe2/live'
import type { LevelDone } from '../../../shared/poe2/live/level-news'
import type { PlayedWith } from './level-follower'
import type { OwnCharacter } from './own-numbers'
import type { WhoPlays } from './own-pieces'
import type { SaidBy } from './said-build'

export type LiveDesk = {
  readonly state: () => LiveState
  /** On from the first opening, unless the person turned it off. */
  readonly start: () => Promise<void>
  readonly setOn: (on: boolean) => Promise<void>
  /** Looks now, without waiting for the next second. `isAsked`: somebody needs what is in the file at
   *  this very moment, even when Windows says that it did not change. */
  readonly look: (isAsked?: boolean) => Promise<void>
  /** Whether the AI may know how the person is. Only while the log is read. */
  readonly setAi: (ai: boolean) => Promise<void>
  /** The AI asked for the character and could not know of it. */
  readonly aiMissed: () => void
  /** The log in the folder the person chose, or null when there is none in it. */
  readonly useLog: (log: string | null) => Promise<void>
  readonly answer: (answer: LiveAnswer) => Promise<void>
  /** How many tree points the character shown has, or null to go by the log alone again. Before the
   *  game told of one, the number waits for it. */
  readonly correct: (points: number | null) => Promise<void>
  /** Points marked as taken or not with a click, until the game says otherwise. Nothing changes when
   *  another character is shown by then. */
  readonly mark: (click: PointClick) => Promise<void>
  /** Puts back what the last click changed, in the same character. */
  readonly undoMark: (of: string) => Promise<void>
  /** How many points the person read in the game that a set of weapons still takes, or no longer that. */
  readonly sayRoom: (said: RoomSaid) => Promise<void>
  /** Erases when the person plays, that they died and the points they marked. False when a file of it may be left. */
  readonly forgetSession: () => Promise<boolean>
  /** The person did what the last levels changed. */
  readonly levelDone: (done: LevelDone) => Promise<void>
  /** `played`: of whom that build is, or the character without one; null while that is not known, and
   *  missing where there is only one build to know of. */
  readonly buildChanged: (build: Poe2Build | null, played?: PlayedWith | null) => void
  /** Which of the kept builds is played, until the game shows anything newer. Of one just
   *  brought, who plays it is only supposed. */
  readonly playing: (build: string, kept: readonly Poe2KeptBuild[], by: SaidBy) => Promise<void>
  /** The level and the points to measure; null while one of them is not known. */
  readonly own: () => Omit<OwnCharacter, 'pieces'> | null
  /** The points of any of their characters, in play or not. Null when the log did not tell them all. */
  readonly pointsOf: (character: string) => Pick<OwnCharacter, 'taken' | 'points'> | null
  /** How far any of them got in the campaign, with the bonuses the log told of. */
  readonly campaignOf: (character: string) => LiveState['campaign']
  /** Whose the pieces the person keeps are. */
  readonly who: () => WhoPlays
  /** The last time the game itself spoke for this character, or was opened: what the person kept for it
   *  later may be of the one the game showed next. */
  readonly vouchedAt: (character: string) => number
  /** When the game last began, of what was read since the app was opened. */
  readonly launchedAt: () => number | null
}
