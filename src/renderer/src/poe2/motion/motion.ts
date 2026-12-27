/** `still` while the window is not being used, `off` when the person or the system asked for none. */
export type Motion = 'on' | 'still' | 'off'

const CALM = '(prefers-reduced-motion: reduce)'
/** The curve of the block of the open screen. */
export const EASE = 'cubic-bezier(0.3, 0.7, 0.2, 1)'

// A window that never asks, as the ones beside the game, stays still.
let motion: Motion = 'still'
const running = new Set<Animation>()
/** Of those, the ones that tell of nothing, each with what it moves. */
const ornaments = new Map<Animation, Element>()
/** What tells of something, with what it moves. */
const news = new Map<Animation, Element>()

const listeners = new Set<() => void>()

/** Tells when things may move again, and when they no longer may. */
export function onMotionChange(tell: () => void): () => void {
  listeners.add(tell)
  return () => void listeners.delete(tell)
}

function setMotion(next: Motion): void {
  const isOther = (motion === 'on') !== (next === 'on')
  motion = next
  // The styles in poe2-motion.css follow it.
  document.documentElement.dataset.poe2Motion = next
  if (next !== 'on') {
    running.forEach((animation) => animation.finish())
  }
  if (isOther) {
    listeners.forEach((tell) => tell())
  }
}

export function canMove(): boolean {
  return motion === 'on'
}

/** Also for what the person's own hand moves, which does not wait for the window's focus. */
export function isMotionOff(): boolean {
  return motion === 'off' || matchMedia(CALM).matches
}

/** Nothing moves in a window that is hidden, minimised or without the focus: the person is playing. */
export function watchMotion(isWanted: boolean): () => void {
  const calm = matchMedia(CALM)
  const look = (): void => {
    const isUsed = !document.hidden && document.hasFocus()
    setMotion(!isWanted || calm.matches ? 'off' : isUsed ? 'on' : 'still')
  }
  look()
  calm.addEventListener('change', look)
  document.addEventListener('visibilitychange', look)
  addEventListener('focus', look)
  addEventListener('blur', look)
  return () => {
    calm.removeEventListener('change', look)
    document.removeEventListener('visibilitychange', look)
    removeEventListener('focus', look)
    removeEventListener('blur', look)
  }
}

/** Only `transform` and `opacity`: the page is laid out and painted once, already in its last state,
 *  so what moves can be pressed from the first moment. */
export type Frames = readonly {
  transform?: string
  opacity?: number
  offset?: number
  easing?: string
}[]

/** Once, and only while the window is in use; null when it did not move. */
export function moveOnce(
  element: Element | null | undefined,
  frames: Frames,
  options: { duration: number; delay?: number; easing?: string; pseudoElement?: string },
  isOrnament = false
): Animation | null {
  if (!element || !canMove()) {
    return null
  }
  if (!isOrnament) {
    clearPlaceOf(element)
  }
  const animation = element.animate([...frames], { easing: EASE, fill: 'backwards', ...options })
  running.add(animation)
  const kind = isOrnament ? ornaments : news
  kind.set(animation, element)
  const forget = (): void => {
    running.delete(animation)
    kind.delete(animation)
  }
  animation.finished.then(forget, forget)
  return animation
}

/** What tells of something never shares a place with an ornament, which goes out at once. */
function clearPlaceOf(element: Element): void {
  ornaments.forEach((moved, animation) => {
    if (element.contains(moved) || moved.closest('[data-gesture]')?.contains(element)) {
      animation.finish()
    }
  })
}

/** Whether anything on the screen is being told; it is over within a second. */
export function isTelling(): boolean {
  return news.size > 0
}

/** Whether something is being told in the place, or around it. */
export function isToldIn(place: Element): boolean {
  return [...news.values()].some((moved) => place.contains(moved) || moved.contains(place))
}

/** What can happen, the rarest first. Of those that come together only the first is shown. */
const MOMENTS = [
  'welcome',
  'brought',
  'phase',
  'piece',
  'step',
  'swap',
  'item',
  'item-aside',
  'face',
  'point'
] as const
export type Moment = (typeof MOMENTS)[number]
/** From here up they take the whole screen: what was still moving arrives. */
const LAST_WIDE: Moment = 'phase'

const rankOf = (moment: Moment): number => MOMENTS.indexOf(moment)
let playing: { moment: Moment; moves: readonly Animation[] } | null = null

const isOn = (): boolean => playing?.moves.some((move) => move.playState !== 'finished') ?? false

/** One happening at a time, and none waits for its turn: a lesser one that comes meanwhile is simply
 *  not shown, for the page is already in its last state. */
export function playMoment(moment: Moment, play: () => readonly (Animation | null)[]): void {
  if (!canMove()) {
    return
  }
  const before = isOn() ? playing : null
  if (before && rankOf(before.moment) < rankOf(moment)) {
    return
  }
  if (rankOf(moment) <= rankOf(LAST_WIDE)) {
    running.forEach((animation) => animation.finish())
  } else if (before && before.moment !== moment) {
    before.moves.forEach((move) => move.finish())
  }
  playing = { moment, moves: play().filter((move) => move !== null) }
}

/** Whether something wider than one place of the screen is happening. */
export function isWideMoment(): boolean {
  return isOn() && playing !== null && rankOf(playing.moment) <= rankOf(LAST_WIDE)
}
