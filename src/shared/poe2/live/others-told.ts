import type { LiveState } from './live-state'
import type { Said } from './live-told'

const MOST_OTHERS = 8
/** Most people have one: then there is nothing to tell. */
export const NO_OTHERS = '[]'
/** Those they do not play now: by class and level alone, so it only changes when they play another. */
export const othersSaid = ({ characters = [], question }: LiveState): readonly Said[] =>
  question
    ? []
    : characters
        .slice(1, MOST_OTHERS + 1)
        .flatMap(({ className, level }) =>
          className ? [{ class: className, level: level ?? 'not known' }] : []
        )
