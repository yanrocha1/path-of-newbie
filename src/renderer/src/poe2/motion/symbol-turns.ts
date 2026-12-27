import { canMove, isTelling, onMotionChange } from './motion'
import { durationOf, GESTURES, playGesture, type Gesture } from './symbol-gestures'

/** Crossing a number on the way to another place is not pointing at it. */
const POINTING_MS = 90
const OPENING_MS = 600
/** The next begins while the one before it fades. */
const OPENING_STEP = 0.7
/** For numbers still being calculated when the screen opens. */
const OPENING_TRIES = 12
/** Never two within ten seconds: with the breathing face, more than one passes 6% of a core. */
const PAUSE_MS = 14_000
const PAUSE_EXTRA_MS = 6000
export const REST_AFTER_MS = 60_000

const USES = ['pointermove', 'pointerdown', 'wheel', 'keydown', 'focus'] as const

const isGesture = (name: string | undefined): name is Gesture =>
  GESTURES.some((gesture) => gesture === name)

/** On the screen, with nothing over it, and not a number that is not known. */
function isInSight(region: Element): boolean {
  const { left, top, width, height } = region.getBoundingClientRect()
  const over = document.elementFromPoint(left + width / 2, top + height / 2)
  return over !== null && region.contains(over) && region.querySelector('.unknown') === null
}

function pickOne(screen: Element, gesture: Gesture): Element | null {
  const all = [...screen.querySelectorAll(`[data-gesture='${gesture}']`)].filter(isInSight)
  return all[Math.floor(Math.random() * all.length)] ?? null
}

/** In any order, with the unique piece last: its light is rare. */
function newRound(): Gesture[] {
  const order = GESTURES.filter((gesture) => gesture !== 'unique')
  for (let at = order.length - 1; at > 0; at--) {
    const other = Math.floor(Math.random() * (at + 1))
    ;[order[at], order[other]] = [order[other]!, order[at]!]
  }
  return [...order, 'unique']
}

/** Gives life to the symbols of a screen: one after the other as it opens, the one pointed at, and
 *  then one at a time with long pauses, until the person stops using the app. */
export function watchSymbols(screen: HTMLElement): () => void {
  const moving = new Set<Element>()
  let opening: Gesture[] | null = GESTURES.filter((gesture) => gesture !== 'unique')
  let tries = OPENING_TRIES
  let round: Gesture[] = []
  let usedAt = Date.now()
  let next: number | undefined
  let pointing: number | undefined
  let pointedAt: Element | null = null

  const play = (region: Element, gesture: Gesture): void => {
    const played = moving.has(region) ? null : playGesture(region, gesture)
    if (played) {
      moving.add(region)
      void played.then(() => moving.delete(region))
    }
  }
  const plan = (wait = PAUSE_MS + Math.random() * PAUSE_EXTRA_MS): void => {
    window.clearTimeout(next)
    next = window.setTimeout(take, wait)
  }
  /** The first of the list with something in sight, taken out along with those before it. */
  const playFirst = (list: Gesture[]): Gesture | null => {
    for (let gesture = list.shift(); gesture; gesture = list.shift()) {
      const region = pickOne(screen, gesture)
      if (region) {
        play(region, gesture)
        return gesture
      }
    }
    return null
  }
  function take(): void {
    next = undefined
    // Asleep, without a timer, until the person is back.
    if (!canMove() || Date.now() - usedAt > REST_AFTER_MS) {
      return
    }
    // An ornament waits for what is being told, and does not lose its turn.
    if (isTelling()) {
      plan(OPENING_MS)
      return
    }
    if (opening) {
      const list = [...opening]
      const played = playFirst(list)
      if (played) {
        opening = list
        tries = 0
        plan(durationOf(played) * OPENING_STEP)
        return
      }
      if (tries-- > 0) {
        plan(OPENING_MS)
        return
      }
      opening = null
    } else if (moving.size === 0 && playFirst(round) === null) {
      round = newRound()
      playFirst(round)
    }
    plan()
  }

  const noteUse = (): void => {
    usedAt = Date.now()
    if (next === undefined && canMove()) {
      plan(opening ? OPENING_MS : undefined)
    }
  }
  const point = (event: PointerEvent): void => {
    const region =
      event.pointerType === 'mouse' && event.target instanceof Element
        ? event.target.closest<HTMLElement>('[data-gesture]')
        : null
    if (region === pointedAt) {
      return
    }
    pointedAt = region
    window.clearTimeout(pointing)
    const gesture = region?.dataset.gesture
    if (region && isGesture(gesture) && region.querySelector('.unknown') === null) {
      pointing = window.setTimeout(() => play(region, gesture), POINTING_MS)
    }
  }
  const leave = (): void => {
    pointedAt = null
    window.clearTimeout(pointing)
  }

  const rest = (): void => {
    window.clearTimeout(next)
    window.clearTimeout(pointing)
    next = undefined
  }
  /** Whatever was still to come when all had to stop is not for later. */
  const follow = (): void => {
    rest()
    if (canMove()) {
      noteUse()
    } else {
      opening = null
    }
  }

  const stopFollowing = onMotionChange(follow)
  USES.forEach((name) => addEventListener(name, noteUse, { passive: true }))
  screen.addEventListener('pointerover', point)
  screen.addEventListener('pointerleave', leave)
  if (canMove()) {
    plan(OPENING_MS)
  } else {
    opening = null
  }
  return () => {
    stopFollowing()
    USES.forEach((name) => removeEventListener(name, noteUse))
    screen.removeEventListener('pointerover', point)
    screen.removeEventListener('pointerleave', leave)
    rest()
  }
}
