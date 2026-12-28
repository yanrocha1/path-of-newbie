import type { LiveState } from './live-state'
import type { Said } from './live-told'

/** Nobody in the campaign has any. */
export const NO_MAPS = '[]'
/** How the last maps went, without which ones they were. */
export const mapsSaid = ({ maps = [], question }: LiveState): readonly Said[] =>
  question
    ? []
    : maps.map(({ level, minutes, deaths }) => ({
        areaLevel: level,
        minutes: minutes ?? 'not known',
        deaths: deaths ?? 'not known'
      }))
