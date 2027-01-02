import type { Poe2Build } from '../../../shared/poe2/build'
import type { CopiedHead, CopiedItemCard, CopiedKept } from '../../../shared/poe2/copied-item'
import type { StandingNow } from '../copied-item/copied-list-desk'
import type { judgeForPlayed } from './judge-copied'
import type { OtherBuilds } from './other-builds'
import type { Righted } from './worn-places'

/** The person as they are now, for the item they copy. */
export type LiveForCopied = {
  /** They wear it. `compared`: the place its card spoke of. `isAllRead`: the app knows all its lines. */
  readonly wear: (
    text: string,
    head: CopiedHead,
    compared: string | null,
    isAllRead: boolean
  ) => Promise<CopiedKept>
  readonly judge: ReturnType<typeof judgeForPlayed>
  /** Told each time the person changes the pieces they said they wear, with the texts of them all, and
   *  the one they said to be in another place. */
  readonly onPieces: (
    listener: (texts: readonly string[], ...righted: readonly Righted[]) => void
  ) => void
  /** Told when another character is in play, or its build is another one. */
  readonly onPlayed: (listener: (character: string | null) => void) => void
  /** What is sure of an item before it is measured. */
  readonly soon?: (text: string, head: CopiedHead) => Promise<CopiedItemCard['soon'] | null>
  /** Brings the person into the open engine, before the next item. */
  readonly makeReady?: () => void
  /** Their other kept builds, for what does not serve the one in play. */
  readonly others?: OtherBuilds
  /** The build being played; null while it is not known which one that is. */
  readonly buildNow?: () => Promise<Poe2Build | null>
  /** Whether the person wants the game followed. */
  readonly isFollowing?: () => boolean
  readonly isTest?: boolean
  /** The jewel copied last, for when they ask the AI to place it. */
  readonly noted?: (card: CopiedItemCard | null) => void
  /** For the list of what was copied. */
  readonly list?: {
    readonly stand: () => Promise<StandingNow>
    /** As `judge`, for an item nobody is waiting for: it goes after any other, and says nothing of who
     *  is in play. */
    readonly judge: (
      text: string,
      signal: AbortSignal
    ) => ReturnType<ReturnType<typeof judgeForPlayed>>
    /** Told when anything known of the person may be another. */
    readonly onStanding: (listener: () => void) => void
    readonly mayTellAi: () => boolean
  }
}
