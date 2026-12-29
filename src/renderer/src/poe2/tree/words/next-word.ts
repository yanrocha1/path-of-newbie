import { stateOf } from '../scene-cells'
import type { TreePoint } from '../tree-scene'
import { boxOnSide, CLOSE, placeBeside, type Placed } from './place-words'
import { isInside, toScreen, type WordBox, type WordRoom, type WordView } from './word-room'

/** From farther than this it is not beside its point, and a nearer place is looked for. */
const BESIDE = 13
/** It is looked for again only once the map is this much closer or farther. */
const AGAIN = 1.08
/** Milliseconds on one side, at least: two changes in a row cannot be followed. */
const STAYS = 700
/** How far it may go along the side where it is. */
const ALONG = [...CLOSE, 13, 22, 34, 48] as const
/** And around it, in radians: still the same side. */
const AROUND = [0, 0.12, -0.12, 0.24, -0.24] as const

/** The side of its point where the name is, the same while it fits. */
export type NextSide = {
  readonly id: number
  readonly turn: { readonly x: number; readonly y: number }
  readonly apart: number
  readonly isSmall: boolean
  /** The scale it was last looked for at. */
  at: number
  /** When it came to this side. */
  readonly since: number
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

export const touch = (a: WordBox, b: WordBox): boolean =>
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
  for (const isSmall of [false, true]) {
    const close = placeBeside(free, from, halfOf(isSmall), 'lines', true)
    if (close) {
      return { ...close, isSmall }
    }
  }
  const large = placeBeside(free, from, halfOf(false), 'lines')
  const small =
    !large || large.apart > BESIDE * 1.7 ? placeBeside(free, from, halfOf(true), 'lines') : null
  return small && (!large || small.apart < large.apart)
    ? { ...small, isSmall: true }
    : large && { ...large, isSmall: false }
}

type Found = {
  side: NextSide
  /** Null while it fits nowhere and cannot change sides yet. */
  place: Placed | null
  /** Milliseconds until it may change sides, when it should. */
  wait?: number
}

/** Where the name of the next point goes. It changes sides only when it no longer fits or is away
 *  from its point, never twice in a row, and never because the map stopped. */
export function placeNext(before: NextSide | null, ask: Ask): Found | null {
  const { view, point, reach, halfOf, taken, how, room } = ask
  const { scale } = view.camera
  const from = toScreen(view, point)
  if (!isInside({ ...from, halfWide: 0, halfTall: 0 }, view)) {
    return null
  }
  const old = before?.id === point.node.id && !ask.isFresh ? before : null
  const placeOf = ({ turn, apart, isSmall }: NextSide): Placed => ({
    turn,
    apart,
    box: boxOnSide({ ...from, reach }, turn, apart, halfOf(isSmall))
  })
  const known = old && placeOf(old)
  const kept = old && known && isInside(known.box, view) ? { side: old, place: known } : null
  if (how === 'dragged' && old) {
    return kept
  }
  const fits = kept !== null && isClear(view, kept.place.box, taken, point)
  const since = old ? Math.max(old.at / scale, scale / old.at) : Infinity
  const wantsNearer = fits && how === 'zoomed' && kept.side.apart > BESIDE
  if (kept && fits && (!wantsNearer || since < AGAIN)) {
    return kept
  }
  const wait = old ? old.since + STAYS - performance.now() : 0
  if (old && wait > 0) {
    const along = fits ? null : alongSide(old, (side) => placeOf(side), ask)
    return along ?? (fits ? kept : { side: old, place: null, wait })
  }
  if (kept && how === 'zoomed' && since < AGAIN) {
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
  // Its first place is no change.
  const side: NextSide = {
    id: point.node.id,
    turn,
    apart,
    isSmall,
    at: scale,
    since: old ? performance.now() : -Infinity
  }
  return { side, place: placeOf(side) }
}

/** On the side where it already is, a little nearer or farther. */
function alongSide(
  old: NextSide,
  placeOf: (side: NextSide) => Placed,
  { view, taken, point }: Ask
): Found | null {
  for (const isSmall of old.isSmall ? [true] : [false, true]) {
    for (const apart of ALONG) {
      for (const by of AROUND) {
        const { x, y } = old.turn
        const [cos, sin] = [Math.cos(by), Math.sin(by)]
        const turn = { x: x * cos - y * sin, y: x * sin + y * cos }
        const side = { ...old, turn, isSmall, apart }
        const place = placeOf(side)
        if (isClear(view, place.box, taken, point)) {
          return { side, place }
        }
      }
    }
  }
  return null
}
