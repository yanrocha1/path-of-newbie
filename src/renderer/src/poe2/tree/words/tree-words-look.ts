import { halfDrawn } from '../draw-points'
import { stateOf } from '../scene-cells'
import type { WordLook } from './draw-words'

/** The next point is drawn larger than its frame, with two rings. */
const LEAST_NEXT = 34

/** The tree of passives. */
export const TREE_WORDS: WordLook = {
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
    return state === 'next' ? Math.max(LEAST_NEXT, half * 1.6) : half + (point.set ? 5 : 2)
  }
}
