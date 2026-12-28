import type { LiveState } from '../../../shared/poe2/live'
import type { GemLevels } from '../../../shared/poe2/live/level-news'
import type { AtlasIds } from './atlas-lines'
import type { PassivePoints } from './passive-points'

/** What the desk needs from around it. */
export type Outside = {
  readonly folder: string
  readonly mayRead: (log: string) => boolean
  readonly findLog: () => Promise<string | null>
  /** Whether the game is open on this PC, given its log; null when that cannot be known. */
  readonly isGameOpen?: (log: string | null) => Promise<boolean | null>
  /** Milliseconds that never go back. */
  readonly now?: () => number
  readonly loadPoints: () => Promise<PassivePoints>
  /** How the log calls the points of the Atlas; null when that cannot be known now. */
  readonly loadAtlas?: () => Promise<AtlasIds | null>
  /** From which level each gem can be used. */
  readonly loadGems?: () => Promise<GemLevels>
  /** `isClick`: the person marked a point, and may be about to mark another. */
  readonly changed: (state: LiveState, isClick?: boolean) => void
}
