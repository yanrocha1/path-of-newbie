import { create } from 'zustand'
import type { LevelDone } from '../../../../shared/poe2/live/level-news'
import type {
  LiveAnswer,
  LiveState,
  LiveTrouble,
  PointClick,
  RoomSaid
} from '../../../../shared/poe2/live'

/** `state`: what the game says of the person's character, as main tells it. Null until it said
 *  something. `seenTrouble`: the one the person already read, wherever its notice was then. */
export const useLive = create<{ state: LiveState | null; seenTrouble: LiveTrouble | null }>(() => ({
  state: null,
  seenTrouble: null
}))

const take = (state: LiveState): void => useLive.setState({ state })

export function watchLive(): () => void {
  const { poe2Live } = window.api
  const stop = poe2Live.onChanged(take)
  void poe2Live
    .get()
    .then(take, (error: unknown) => console.error('[poe2] the game log did not answer', error))
  return stop
}

/** False when it could not be done; the screen keeps what main last said. */
export async function ask(what: () => Promise<LiveState>): Promise<boolean> {
  try {
    take(await what())
    return true
  } catch (error) {
    console.error('[poe2] the game log was not changed', error)
    return false
  }
}

export const turnLive = (on: boolean): Promise<boolean> => ask(() => window.api.poe2Live.setOn(on))
export const letAiKnow = (ai: boolean): Promise<boolean> => ask(() => window.api.poe2Live.setAi(ai))
export const chooseGameFolder = (): Promise<boolean> =>
  ask(() => window.api.poe2Live.chooseFolder())
/** How many tree points the person has, or null to go by the game alone again. */
export const correctPoints = (points: number | null): Promise<boolean> =>
  ask(() => window.api.poe2Live.correct(points))
/** One click on the tree: these points were taken, or no longer are. */
export const markPoints = (click: PointClick): Promise<boolean> =>
  ask(() => window.api.poe2Live.mark(click))
/** How many points the game still lets them put in a set of weapons, or null to go by the app's count. */
export const sayRoom = (said: RoomSaid): Promise<boolean> =>
  ask(() => window.api.poe2Live.sayRoom(said))
export const undoMarked = (of: string): Promise<boolean> =>
  ask(() => window.api.poe2Live.undoMark(of))
export const answerLive = (answer: LiveAnswer): Promise<boolean> =>
  ask(() => window.api.poe2Live.answer(answer))
/** What the last levels changed is done, of what was on the screen. */
export const markLevelDone = (done: LevelDone): Promise<boolean> =>
  ask(() => window.api.poe2Live.levelDone(done))
