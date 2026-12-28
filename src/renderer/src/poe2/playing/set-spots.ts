import { halfDrawn } from '../tree/draw-points'
import type { Camera, Size } from '../tree/tree-camera'
import type { TreePoint } from '../tree/tree-scene'
import type { Lead } from './draw-leads'
import { placeNumbers } from './number-places'
import { UNDER_THE_WORDS, type Part } from './uncovered'

/** As far as two things to press are apart. */
const BESIDE = 9

/** The name of the sets, and the buttons in its row: no number goes over them. */
function partsOf(key: HTMLElement | null, map: HTMLElement | null): readonly Part[] {
  if (!key || !map) {
    return []
  }
  const whole = map.getBoundingClientRect()
  const around = map.parentElement?.querySelectorAll('.pl-tools') ?? []
  return [...around, ...key.children].map((one) => {
    const part = one.getBoundingClientRect()
    return {
      left: part.left - whole.left - BESIDE,
      top: part.top - whole.top - BESIDE,
      right: part.right - whole.left + BESIDE,
      bottom: part.bottom - whole.top + BESIDE
    }
  })
}

/** In a build with sets each number tells one, so from afar they step aside instead of hiding. */
export function placeSetSpots(
  numbered: readonly TreePoint[],
  spots: ReadonlyMap<number, HTMLElement>,
  view: { now: Camera; size: Size; map: HTMLElement | null; key: HTMLElement | null }
): readonly Lead[] {
  const { now, size } = view
  const all = numbered.flatMap((point) => {
    const spot = spots.get(point.node.id)
    const x = (point.x - now.x) * now.scale + size.width / 2
    const y = (point.y - now.y) * now.scale + size.height / 2
    const isSeen = x > 0 && y > UNDER_THE_WORDS && x < size.width && y < size.height
    return spot ? [{ point, spot, x, y, isSeen, half: spot.offsetWidth / 2 }] : []
  })
  const seen = all.filter(({ isSeen }) => isSeen)
  const frame = { left: 0, top: UNDER_THE_WORDS / 2, right: size.width, bottom: size.height }
  const places = placeNumbers(seen, frame, partsOf(view.key, view.map))
  return all.flatMap((one) => {
    const { point, spot, x, y, half, isSeen } = one
    const to = places[seen.indexOf(one)] ?? { x, y }
    const isAside = Math.hypot(to.x - x, to.y - y) > 1
    // Hidden, it would lose the keyboard.
    const isKept = isSeen || document.activeElement === spot
    spot.style.visibility = isKept ? 'visible' : 'hidden'
    spot.style.transform = `translate(-50%, -50%) translate(${to.x}px, ${to.y}px)`
    // The drawing's own tag is in sight there, and one is enough.
    spot.classList.toggle('told', !isAside && halfDrawn(point, now.scale, 1) > half)
    return isAside ? [{ from: { x, y }, to, set: point.set }] : []
  })
}

/** Closer than this, in pixels, one number would cover another. */
const SPOTS_APART = 22

/** In a build without sets, from afar the first of them stands for the others. */
export function placePlainSpots(
  numbered: readonly TreePoint[],
  spots: ReadonlyMap<number, HTMLElement>,
  { now, size }: { now: Camera; size: Size }
): void {
  const placed: { x: number; y: number }[] = []
  for (const { node, x: atX, y: atY } of numbered) {
    const spot = spots.get(node.id)
    if (!spot) {
      continue
    }
    const x = (atX - now.x) * now.scale + size.width / 2
    const y = (atY - now.y) * now.scale + size.height / 2
    const isSeen = x > 0 && y > UNDER_THE_WORDS && x < size.width && y < size.height
    const isApart = placed.every((other) => Math.hypot(other.x - x, other.y - y) > SPOTS_APART)
    if (isSeen && isApart) {
      placed.push({ x, y })
    }
    // Hidden, it would lose the keyboard.
    const isKept = (isSeen && isApart) || document.activeElement === spot
    spot.style.visibility = isKept ? 'visible' : 'hidden'
    spot.style.transform = `translate(-50%, -50%) translate(${x}px, ${y}px)`
  }
}
