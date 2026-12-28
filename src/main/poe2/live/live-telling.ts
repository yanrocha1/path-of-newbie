import {
  classOfBuild,
  withMarked,
  type LiveState,
  type OwnNumbers,
  type WornPiece
} from '../../../shared/poe2/live'
import { liveTold, type LiveTold } from '../../../shared/poe2/live/live-told'
import { treeFor, type Poe2CompactTree } from '../../../shared/poe2/tree'
import type { WhoPlays } from './own-pieces'
import type { Played } from './played'

/** The person's message waits for the numbers no longer than this. */
export const NUMBERS_WAIT_MS = 4000
/** Nor longer than this for what the game wrote just now. */
export const LOOK_WAIT_MS = 1500

/** Only the class is known, by the build the person said. */
const UNTOLD = { level: null, taken: null, source: 'by-hand', at: null } as const

type Known = {
  readonly state: () => LiveState
  /** Reads what the game wrote up to this moment. */
  readonly look: () => Promise<void>
  readonly tree: () => Promise<Poe2CompactTree | null>
  readonly played: () => Promise<Played>
  readonly pieces: () => Promise<readonly WornPiece[]>
  readonly who: () => WhoPlays
  readonly numbers: () => Promise<OwnNumbers>
}

export function atMost<T>(wanted: Promise<T>, ms: number): Promise<T | null> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => resolve(null), ms)
    wanted.then(resolve, reject).finally(() => clearTimeout(timer))
  })
}

/** With the game not followed, or not found, there is no log to keep from the AI, only what was marked
 *  in the app. */
export const mayTellAi = ({ on, ai, character }: LiveState): boolean =>
  !on || ai === 'on' || (ai === 'unasked' && character === null)

/** What the AI is told of the person, and only while they let it know: the same points the screens
 *  show, as they are when the question is sent. */
export function liveTelling(known: Known, waitMs = NUMBERS_WAIT_MS) {
  const may = (): boolean => mayTellAi(known.state())
  const playing = (): string => {
    const who = known.who()
    return who.is === 'character' ? who.key : who.is
  }
  async function tell(withBuild: boolean): Promise<LiveTold | null> {
    const before = playing()
    const { who, kept, saved } = await known.played()
    const now = (): LiveState => {
      const state = known.state()
      const said = who.is === 'said' && {
        className: classOfBuild(who.build),
        character: UNTOLD
      }
      return withMarked({ ...state, ...said }, withBuild ? kept : null)
    }
    // What they kept in the app is theirs, whether the game told of them or not.
    if (!may() || (!now().character && (await known.pieces()).length === 0)) {
      return null
    }
    const build = withBuild ? (saved?.build ?? null) : null
    const [tree, pieces, numbers] = await Promise.all([
      known.tree(),
      known.pieces(),
      build ? atMost(known.numbers(), waitMs).catch(() => null) : null
    ])
    // They may have turned it off meanwhile.
    if (!may()) {
      return null
    }
    // They changed character meanwhile: the pieces and the numbers are of the one before.
    return playing() === before
      ? liveTold({
          state: now(),
          tree: tree && treeFor(tree, now().className ?? null),
          build,
          whichBuild: 'build' in who && !who.build.current ? 'not-on-screen' : who.is,
          pieces,
          isWhoKnown: before !== 'unsure',
          numbers
        })
      : tell(withBuild)
  }
  return async (withBuild: boolean): Promise<LiveTold | null> => {
    if (known.state().on && may()) {
      await atMost(known.look(), LOOK_WAIT_MS).catch(() => null)
    }
    return tell(withBuild)
  }
}
