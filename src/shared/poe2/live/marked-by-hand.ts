import type { Poe2KeptBuild } from '../build'
import type { LiveState } from './live-state'
import { classOfBuild } from './played-build'

type Marked = Pick<Poe2KeptBuild, 'marked' | 'className' | 'ascendancy'>

/** The points the person marked by hand in this build, where the game tells of none: its word comes
 *  first, on the screens and for the AI. */
export function withMarked(state: LiveState, kept: Marked | null): LiveState {
  const taken = kept?.marked
  if (!taken || state.character?.taken) {
    return state
  }
  return {
    ...state,
    className: state.className ?? classOfBuild(kept),
    missing: null,
    character: {
      level: state.character?.level ?? null,
      taken,
      source: 'by-hand',
      at: state.character?.at ?? null
    }
  }
}
