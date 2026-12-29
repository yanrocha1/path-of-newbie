import { halfDrawn } from '../draw-points'
import { stateOf } from '../scene-cells'
import type { TreePoint } from '../tree-scene'
import type { WordLook } from './draw-words'

/** The next point is drawn larger than its frame, with two rings. */
const LEAST_NEXT = 34

/** A tree of passives, and which is its point to take now. */
export const treeWords = (isNext: (point: TreePoint) => boolean): WordLook => ({
  isNext,
  isBig: ({ node }) => node.kind === 'notable' || node.kind === 'keystone',
  restFrom: 0.17,
  saysNext: true,
  reachOf: (point, { camera, size }) => {
    const state = stateOf(point)
    if (state === 'off') {
      return point.radius * camera.scale
    }
    const room = Math.min(1, Math.max(0.6, size.width / 620))
    const half = Math.max(point.radius * camera.scale, halfDrawn(point, camera.scale, room))
    return isNext(point) ? Math.max(LEAST_NEXT, half * 1.6) : half + (point.set ? 5 : 2)
  }
})

export const TREE_WORDS = treeWords((point) => stateOf(point) === 'next')
