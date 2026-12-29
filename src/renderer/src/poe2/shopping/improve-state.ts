import type { WishesBefore, WishesRead } from '../wishes/use-piece-wishes'

/** What the engine said of one worn piece the build would change. */
export type Said =
  | 'gain'
  | 'reading'
  /** Measured, and no change of it makes the person better. */
  | 'good'
  | 'costs'
  | 'unique'
  /** Not measured, and never called good. */
  | 'not-measured'
  | 'unknown'
  | 'no-level'
  | 'not-in-hand'

export function saidOf(read: WishesRead | WishesBefore): Said {
  if (typeof read === 'string') {
    return read === 'calculating' || read === 'again' || read === 'anew' ? 'reading' : read
  }
  // Measured with the piece of the build: it says nothing of what the person wears.
  if (read.own === null) {
    return 'unknown'
  }
  // An answer without a number is no gain.
  return read.status === 'wishes' ? (read.wishes.length > 0 ? 'gain' : 'good') : read.status
}

const NEVER_ASKED: readonly Said[] = ['no-level', 'not-in-hand']
const WITHOUT_GAIN: readonly Said[] = ['good', 'costs', 'unique']
export const isWithoutGain = (said: Said): boolean => WITHOUT_GAIN.includes(said)
export const isUnmeasured = (said: Said): boolean =>
  said !== 'gain' && said !== 'reading' && !isWithoutGain(said)

export type Standing =
  /** Which build the character in play has is still a question, so nothing of theirs can be measured. */
  | 'whose'
  | 'other-character'
  | 'no-pieces'
  | 'no-goal'
  | 'gain'
  | 'reading'
  | 'failed'
  | 'missing'
  | 'not-all'
  | 'no-gain'
  | 'other-set'
  | 'who'
  | 'up-to-date'

/** What the tab can say, and nothing more than it knows. `up-to-date` is the last one: it takes every
 *  piece the build names, seen on the character of this build. */
export function standingOf(known: {
  /** `unsure`: nobody said yet whose the pieces are, or which build is played. */
  readonly character: 'of-the-build' | 'other' | 'unsure' | 'asked'
  readonly hasOwn: boolean
  /** How many pieces the build names, and how many of those places the app knows nothing of. */
  readonly named: number
  readonly missing: number
  readonly said: readonly Said[]
  /** The weapons that are not on the screen are not yet those of the build. */
  readonly otherSet: boolean
}): Standing {
  const { character, hasOwn, named, missing, said, otherSet } = known
  if (character === 'asked') {
    return 'whose'
  }
  if (character === 'other') {
    return 'other-character'
  }
  if (!hasOwn) {
    return 'no-pieces'
  }
  if (named === 0) {
    return 'no-goal'
  }
  if (said.includes('gain')) {
    return 'gain'
  }
  if (said.includes('reading')) {
    return 'reading'
  }
  if (said.length > 0 && said.every((one) => NEVER_ASKED.includes(one) || one === 'unknown')) {
    return 'failed'
  }
  if (missing > 0) {
    return 'missing'
  }
  if (said.some(isUnmeasured)) {
    return 'not-all'
  }
  if (said.length > 0) {
    return 'no-gain'
  }
  if (otherSet) {
    return 'other-set'
  }
  return character === 'unsure' ? 'who' : 'up-to-date'
}
