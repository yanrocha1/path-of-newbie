import type { Poe2Build } from '../../../shared/poe2/build'
import { LIVE_OFF, type LiveState, type LiveTrouble } from '../../../shared/poe2/live'
import { atlasHeard, type AtlasIds } from './atlas-lines'
import type { LevelFollower } from './level-follower'
import type { LiveMemory } from './live-memory'
import type { PassivePoints } from './passive-points'
import type { Rebuilt } from './rebuilt'
import { saidPart } from './said-build'
import { shownPart } from './shown-character'

/** The character the person chose, and when the game had been opened by then. `isSupposed`: they only
 *  brought a build that goes with it. */
export type Picked = {
  readonly opened: string | null
  readonly key: string
  readonly isSupposed: boolean
}

type Now = {
  readonly memory: LiveMemory | null
  readonly rebuilt: Rebuilt | null
  readonly points: PassivePoints | null
  readonly atlas: AtlasIds | null
  readonly build: Poe2Build | null
  readonly isReading: boolean
  readonly trouble: LiveTrouble | null
  readonly switched: LiveState['switched']
  readonly picked: Picked | null
}

function plainState(now: Now): LiveState {
  const { memory, rebuilt, points, atlas, build, isReading, trouble, switched, picked } = now
  return memory
    ? {
        ...LIVE_OFF,
        on: true,
        ai: memory.ai === true ? 'on' : memory.ai === false ? 'off' : 'unasked',
        isReading,
        trouble,
        ...(memory.untold && { untold: true }),
        ...(rebuilt &&
          points &&
          shownPart(rebuilt, points, memory.counts, build, memory.signs?.isWhole)),
        ...(switched && switched.to === rebuilt?.current && { switched }),
        ...(picked &&
          picked.key === rebuilt?.current &&
          picked.opened === rebuilt.opened &&
          (picked.isSupposed ? { isSupposed: true } : { isSaid: true })),
        ...(rebuilt && atlas && rebuilt.atlas.length > 0 && { atlas: atlasHeard(rebuilt, atlas) }),
        ...saidPart(memory.said)
      }
    : LIVE_OFF
}

/** What the screens hear. */
export function stateOf(now: Now, levels: Pick<LevelFollower, 'news'>): LiveState {
  const { memory, rebuilt, isReading } = now
  const levelNews =
    memory && rebuilt && !isReading && memory.said?.character !== null
      ? levels.news(memory, rebuilt)
      : null
  return { ...plainState(now), ...(levelNews && { levelNews }) }
}
