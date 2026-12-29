import type { WordLook } from '../../tree/words/draw-words'
import type { TreePoint } from '../../tree/tree-scene'
import { halfOf, READ_FROM, type MainPoint } from './main-scene'

const isMain = (point: TreePoint): point is MainPoint => 'point' in point

/** The trees of the Atlas. The name of the next one is the title over the map already. */
export const ATLAS_WORDS: WordLook = {
  isNext: (point) => point.planned === 'next' && !point.marked,
  isBig: (point) => isMain(point) && (point.point === 'notable' || point.point === 'choice'),
  restFrom: READ_FROM,
  saysNext: false,
  reachOf: (point, { camera }) =>
    isMain(point)
      ? halfOf(point, camera.scale) *
          (point.point === 'start' ? 1.5 : point.planned === 'next' ? 1.15 : 1) +
        3
      : 0
}
