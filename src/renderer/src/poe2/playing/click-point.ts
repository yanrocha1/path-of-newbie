import { create } from 'zustand'
import { heldWithout, wayUpTo } from '../../../../shared/poe2/live/point-clicks'
import { pathStages } from '../../../../shared/poe2/live/said-points'
import type { WeaponSet } from '../../../../shared/poe2/live/said-rooms'
import { letGoWith, takenWith } from '../../../../shared/poe2/live/set-clicks'
import {
  correctPoints,
  markPoints,
  sayRoom,
  undoMarked,
  useLive as useLog
} from '../live/live-store'
import { markByHand, sayRoomByHand, undoByHand, useLive } from './live-character'
import type { Path } from './path-of-build'
import { backToTheFile, tellByHand } from './told-by-hand'

/** What the last click changed, when one more click on the point would not put it back. */
export type Clicked = { readonly n: number; readonly taken: boolean }

const SHOWN_MS = 12_000
const useClicked = create<{ clicked: (Clicked & { readonly of: string }) | null }>(() => ({
  clicked: null
}))
let leaving: ReturnType<typeof setTimeout> | undefined

function tell(clicked: (Clicked & { readonly of: string }) | null): void {
  clearTimeout(leaving)
  useClicked.setState({ clicked })
  if (clicked) {
    leaving = setTimeout(() => useClicked.setState({ clicked: null }), SHOWN_MS)
  }
}
export const forgetClicked = (): void => tell(null)

/** Whose the points are: the character the game tells of, or whoever follows this build. */
const whoseOf = ({ owner }: Path): string =>
  useLive.getState().game ? (useLog.getState().state?.characters[0]?.id ?? '') : owner

/** Nothing of a character of another class, nor of one whose points nobody knows. */
export const canClick = ({ points, data, inGame }: Path): boolean => {
  const { game } = useLive.getState()
  return (
    points !== null &&
    Boolean(data) &&
    (!game || (game.taken !== null && Boolean(inGame) && !game.elsewhere))
  )
}

/** Of the build on the screen and the person of now. */
export function useLastClicked(path: Path | null): Clicked | null {
  const clicked = useClicked((state) => state.clicked)
  return clicked && path && clicked.of === whoseOf(path) ? clicked : null
}

/** Nobody said which points the person has, and those of the finished build are not theirs. */
const isUnknown = ({ points }: Path): boolean =>
  points !== null && points.estimated && points.next.length === 0

/** Null where the points of the build are of an older tree than the one clicked. */
const setsOn = ({ sets }: Path, { version }: NonNullable<Path['data']>): Path['sets'] =>
  sets?.ground.tree.version === version ? sets : null

/** The one way a click marks a point or takes the mark back, in every place that shows the tree. */
export function clickPoint(
  path: Path,
  id: number,
  isTaken: boolean,
  /** The points of the stage on the screen, when it shows none of them as theirs. */
  shown: readonly number[] | null = null,
  /** What goes in the other set of weapons with the same point. */
  also: readonly number[] = []
): void {
  const { points, build, phases, owner } = path
  const { game, byHand } = useLive.getState()
  const data = game ? path.inGame : path.data
  if (!points || !data || !canClick(path)) {
    return
  }
  const isFirst = shown !== null || isUnknown(path)
  // What an older tree lacks is theirs all the same.
  const held = isFirst ? [] : [...new Set([...points.taken, ...(game?.taken ?? [])])]
  const has = new Set(held)
  const stages = pathStages(build, phases).map((stage) => stage.points)
  if (isTaken ? !stages.flat().includes(id) || !data.nodes[String(id)] : !has.has(id)) {
    return
  }
  // The ascendancy's are of no set.
  const sets = data.nodes[String(id)]?.ascendancy ? null : setsOn(path, data)
  const alone = sets
    ? isTaken
      ? takenWith(sets, id, { held, named: game?.taken ?? held, shown: shown ?? [] })
      : letGoWith(sets, id, held)
    : isTaken
      ? wayUpTo(id, {
          tree: data,
          held,
          named: game?.taken ?? held,
          way: isFirst ? [] : [...points.next, ...points.ascendancy].map((one) => one.id),
          build: [shown ?? [], ...stages.slice(points.stage), ...stages.slice(0, points.stage)]
        })
      : heldWithout(id, { tree: data, held })
  const changed = [...new Set([...alone, ...also.filter((one) => !has.has(one))])]
  if (changed.length === 0) {
    return
  }
  const of = whoseOf(path)
  const counted = isTaken ? changed.filter((one) => has.has(one)) : []
  if (game) {
    void markPoints({ of, taken: isTaken, points: changed, counted })
  } else {
    const out = new Set(changed)
    const before = byHand[owner]?.dropped ?? []
    const others = before.filter((one) => !out.has(one))
    markByHand(
      owner,
      isTaken
        ? { taken: [...new Set([...held, ...changed])], dropped: others }
        : { taken: held.filter((one) => !out.has(one)), dropped: [...changed, ...others] }
    )
    tellByHand(path)
  }
  const n = changed.length - counted.length || changed.length
  // One the build does not ask for again could not be clicked back.
  const isLost = !isTaken && !stages.slice(points.stage).flat().includes(id)
  // Its jewel goes with it, so the way back is said too.
  const isSocket = !isTaken && data.nodes[String(id)]?.kind === 'jewel'
  tell(n > 1 || isLost || isFirst || isSocket ? { of, n, taken: isTaken } : null)
}

/** Of the next points. Where nobody knows which ones they have, only how many. */
export function takePoint(path: Path, id: number): void {
  const { points } = path
  const place = points?.next.findIndex((one) => one.id === id) ?? -1
  if (canClick(path)) {
    // One point of the levels pays for one in each set: they are taken together.
    const step = path.sets?.steps[0]?.put ?? []
    const isStep = step.some((one) => one.id === id)
    clickPoint(path, id, true, null, isStep ? step.map((one) => one.id) : [])
  } else if (points && place >= 0 && !useLive.getState().game?.elsewhere) {
    void correctPoints(points.count + place + 1)
  }
}

/** What the person reads in the game of a set of weapons, or null to go by the app's count again. */
export function sayRoomOf(path: Path, set: WeaponSet, open: number | null): void {
  if (useLive.getState().game) {
    void sayRoom({ of: whoseOf(path), set, open })
  } else {
    sayRoomByHand(path.owner, set, open)
  }
}

export function undoClick(path: Path): void {
  if (useLive.getState().game) {
    void undoMarked(whoseOf(path))
  } else {
    undoByHand(path.owner)
    tellByHand(path)
    backToTheFile(path.owner, path.build)
  }
  forgetClicked()
}
