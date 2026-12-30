import { readWindowsProcessIdentityTableFresh } from '../../windows/windows-process-table'
import { programInFront } from '../windows/windows-in-front'
import { isGameName } from './game-open'

/** What the system's own list of open programs says; no program is opened to know it. */
type OpenPrograms = () => Promise<readonly { readonly pid: number; readonly name: string }[]>

/** A number may be given to another program once its own is closed. */
const KNOWN_FOR_MS = 60_000
/** Without the list, the same program may stay in front for hours. */
const ASK_AGAIN_MS = 1000

export type GameFront = {
  /** What is known now, for who asks many times a second. */
  readonly isNow: () => boolean
  /** Open, in front or not, by the last list that was read: nothing more is asked for it. */
  readonly isOpen: () => boolean
  /** The same, after the list of programs is read when it has to be. */
  readonly find: () => Promise<boolean>
  /** Told each time the game comes to the front, and at the next look when it is there already. */
  readonly onEntered: (listener: (game: number) => void) => () => void
  /** Told when it comes to the front and when it leaves. It only says what somebody's look found. */
  readonly onChanged: (listener: (isInFront: boolean) => void) => () => void
}

/** Whether the game is the program in front. Only the number of that program is asked each time; the
 *  list of open programs is read when one comes to the front that was not known. */
export function createGameFront(outside: {
  /** Windows' number for the program in front; 0 when there is none. */
  readonly inFront: () => number
  /** Read after it is asked for: an older list would not have a game just opened. */
  readonly programs: OpenPrograms
  readonly isGame: (name: string) => boolean
}): GameFront {
  const known = new Map<number, { readonly isGame: boolean; readonly at: number }>()
  let last = 0
  let asking: Promise<void> | null = null
  let entered: ((game: number) => void) | null = null
  const followers = new Set<(isInFront: boolean) => void>()
  let wasInFront = false
  /** When the last list could not be read. */
  let missedAt: number | null = null

  function tell(): boolean {
    const isInFront = known.get(last)?.isGame === true
    if (isInFront !== wasInFront) {
      wasInFront = isInFront
      followers.forEach((follower) => follower(isInFront))
    }
    return isInFront
  }

  function came(program: number): void {
    if (known.get(program)?.isGame) {
      entered?.(program)
    }
  }

  function ask(program: number): void {
    if (asking) {
      return
    }
    missedAt = null
    asking = outside
      .programs()
      .catch(() => null)
      .then((programs) => {
        asking = null
        const at = performance.now()
        if (!programs) {
          missedAt = at
          return
        }
        known.clear()
        programs.forEach(({ pid, name }) => known.set(pid, { isGame: outside.isGame(name), at }))
        came(last)
        // Another one came meanwhile, perhaps opened after the list was read.
        if (last !== program && last !== 0 && !known.has(last)) {
          ask(last)
        }
        tell()
      })
  }

  function look(): boolean {
    const now = outside.inFront()
    if (now !== last) {
      last = now
      const one = known.get(now)
      if (one && performance.now() - one.at < KNOWN_FOR_MS) {
        came(now)
      } else if (now !== 0) {
        ask(now)
      }
    } else if (missedAt !== null && now !== 0 && performance.now() - missedAt >= ASK_AGAIN_MS) {
      ask(now)
    }
    return tell()
  }
  return {
    isNow: look,
    isOpen: () => [...known.values()].some(({ isGame }) => isGame),
    async find() {
      let isGame = look()
      while (asking) {
        await asking
        isGame = look()
      }
      return isGame
    },
    onEntered(listener) {
      entered = listener
      last = 0
      return () => {
        if (entered === listener) {
          entered = null
        }
      }
    },
    onChanged(listener) {
      followers.add(listener)
      return () => void followers.delete(listener)
    }
  }
}

/** The one the whole app asks. */
export const gameFront = createGameFront({
  inFront: programInFront,
  programs: () => readWindowsProcessIdentityTableFresh(),
  isGame: isGameName
})
