import { stateOf } from '../scene-cells'
import type { TreePoint } from '../tree-scene'
import { placeBeside, type Placed } from './place-words'
import { isInside, toScreen, type WordBox, type WordRoom, type WordView } from './word-room'

/** From farther than this it is not beside its point, and a nearer place is looked for. */
const BESIDE = 13
const NEARER_EACH = 1.25
/** Where nothing fits it is not looked for again at every step. */
const AGAIN = 1.08

/** The side of its point where the name is, the same while it fits. */
export type NextSide = {
  readonly id: number
  readonly turn: { readonly x: number; readonly y: number }
  readonly apart: number
  readonly isSmall: boolean
  /** The scale it was last looked for at. */
  at: number
}

type Half = { wide: number; tall: number }
type Ask = {
  view: WordView
  point: TreePoint
  /** Of the point, in pixels, as it is drawn now. */
  reach: number
  halfOf: (isSmall: boolean) => Half
  /** What else is written on the map. */
  taken: readonly WordBox[]
  /** `still`: nothing moves. `dragged`: it goes with its point. */
  how: 'still' | 'dragged' | 'zoomed'
  /** The map was not touched yet: its best place, whatever was there. */
  isFresh: boolean
  room: () => WordRoom
}

const touch = (a: WordBox, b: WordBox): boolean =>
  Math.abs(a.x - b.x) < a.halfWide + b.halfWide + 2 &&
  Math.abs(a.y - b.y) < a.halfTall + b.halfTall + 2

/** In sight, over no point of the person or of the plan and over no other words. */
export function isClear(
  view: WordView,
  box: WordBox,
  taken: readonly WordBox[],
  own?: TreePoint
): boolean {
  return (
    isInside(box, view) &&
    !taken.some((one) => touch(one, box)) &&
    !view.scene.points.some((point) => {
      if (point === own || stateOf(point) === 'off') {
        return false
      }
      const { x, y } = toScreen(view, point)
      const away = Math.hypot(
        Math.max(0, Math.abs(x - box.x) - box.halfWide),
        Math.max(0, Math.abs(y - box.y) - box.halfTall)
      )
      return away < view.reachOf(point, view)
    })
  )
}

function search({ halfOf, reach, room, point, view }: Ask): (Placed & { isSmall: boolean }) | null {
  const from = { ...toScreen(view, point), reach }
  const free = room()
  const large = placeBeside(free, from, halfOf(false), 'lines')
  const small =
    !large || large.apart > BESIDE * 1.7 ? placeBeside(free, from, halfOf(true), 'lines') : null
  return small && (!large || small.apart < large.apart)
    ? { ...small, isSmall: true }
    : large && { ...large, isSmall: false }
}

/** Where the name of the next point goes. It changes sides only when it no longer fits, and never
 *  because the map stopped. */
export function placeNext(
  before: NextSide | null,
  ask: Ask
): { side: NextSide; place: Placed } | null {
  const { view, point, reach, halfOf, taken, how, room } = ask
  const { scale } = view.camera
  const from = toScreen(view, point)
  if (!isInside({ ...from, halfWide: 0, halfTall: 0 }, view)) {
    return null
  }
  const old = before?.id === point.node.id && !ask.isFresh ? before : null
  const placeOf = ({ turn, apart, isSmall }: NextSide): Placed => {
    const { wide, tall } = halfOf(isSmall)
    return {
      turn,
      apart,
      box: {
        x: from.x + turn.x * (reach + apart + wide),
        y: from.y + turn.y * (reach + apart + tall),
        halfWide: wide,
        halfTall: tall
      }
    }
  }
  const known = old && placeOf(old)
  const kept = old && known && isInside(known.box, view) ? { side: old, place: known } : null
  if (how === 'dragged' && old) {
    return kept
  }
  const fits = kept !== null && isClear(view, kept.place.box, taken, point)
  const since = old ? Math.max(old.at / scale, scale / old.at) : Infinity
  const wantsNearer = fits && how === 'zoomed' && kept.side.apart > BESIDE && since > NEARER_EACH
  if (kept && (fits ? !wantsNearer : since < AGAIN)) {
    return kept
  }
  const found =
    search(ask) ??
    (kept || how !== 'still'
      ? null
      : placeBeside(room(), { ...from, reach }, halfOf(true), 'anything'))
  if (kept && (!found || (fits && found.apart >= kept.side.apart))) {
    kept.side.at = scale
    return kept
  }
  if (!found) {
    return null
  }
  const { turn, apart } = found
  const isSmall = 'isSmall' in found ? found.isSmall === true : true
  const side: NextSide = { id: point.node.id, turn, apart, isSmall, at: scale }
  return { side, place: placeOf(side) }
}
