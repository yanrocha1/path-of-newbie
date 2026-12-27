import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import type { LevelingActId, LevelingPlan } from '../../../../shared/poe2/leveling'
import { isMotionOff } from '../motion/motion'

/** How far down the room the step of now stands when its act does not fit whole above it. */
const DOWN = 0.3
/** Less of the step than this in view, and it was left behind. */
const SEEN_PX = 24

/** The line over an act goes under the one of the acts. */
const UNDER_PX = -1

type Place = {
  /** The act under the line of the acts. */
  readonly reading: LevelingActId
  /** The step of now is out of view. */
  readonly isAway: boolean
  readonly goBack: () => void
  readonly goTo: (act: LevelingActId) => void
}

/** Opens the list at the step of now, and from then on moves only when the person asks. */
export function useListPlace(
  /** What scrolls: the acts of the plan, under their line. */
  list: RefObject<HTMLDivElement | null>,
  told: { readonly plan: LevelingPlan; readonly home: LevelingActId }
): Place {
  const { plan, home } = told
  const [reading, setReading] = useState(home)
  const [isAway, setAway] = useState(false)
  /** The act pressed: the last ones may be too short to reach the top. */
  const pressed = useRef<LevelingActId | null>(null)

  const partsOf = useCallback(() => {
    const box = list.current
    return (
      box && {
        box,
        line: box.getBoundingClientRect().top,
        room: box.clientHeight,
        acts: [...box.querySelectorAll<HTMLElement>('[data-act]')],
        now:
          box.querySelector('[aria-current="step"][data-step]') ??
          box.querySelector(`[data-act="${home}"]`)
      }
    )
  }, [list, home])

  const look = useCallback(() => {
    const parts = partsOf()
    if (!parts) {
      return
    }
    const { box, line, room, acts, now } = parts
    const isAtEnd = box.scrollTop > 0 && box.scrollTop + box.clientHeight >= box.scrollHeight - 2
    const under = isAtEnd
      ? acts.at(-1)
      : (acts.findLast((act) => act.getBoundingClientRect().top <= line + SEEN_PX) ?? acts[0])
    setReading(pressed.current ?? ((Number(under?.dataset.act) || home) as LevelingActId))
    const step = now?.getBoundingClientRect()
    setAway(
      step !== undefined && (step.bottom < line + SEEN_PX || step.top > line + room - SEEN_PX)
    )
  }, [partsOf, home])

  const move = useCallback(
    (to: Element | null | undefined, down: number, smooth: boolean) => {
      const parts = partsOf()
      if (parts && to) {
        parts.box.scrollTo({
          top: parts.box.scrollTop + to.getBoundingClientRect().top - parts.line - down,
          behavior: smooth && !isMotionOff() ? 'smooth' : 'instant'
        })
      }
    },
    [partsOf]
  )
  const toNow = useCallback(
    (smooth: boolean) => {
      const parts = partsOf()
      const act = parts?.now?.closest('[data-act]')
      if (parts?.now && act) {
        const step = parts.now.getBoundingClientRect()
        const fits = step.bottom - act.getBoundingClientRect().top < parts.room
        move(fits ? act : parts.now, fits ? UNDER_PX : parts.room * DOWN, smooth)
      }
    },
    [partsOf, move]
  )

  const opened = useRef(false)
  useLayoutEffect(() => {
    if (!opened.current) {
      opened.current = true
      toNow(false)
    }
    look()
  }, [plan, toNow, look])

  useEffect(() => {
    const box = list.current
    if (!box) {
      return undefined
    }
    const byHand = (): void => {
      pressed.current = null
    }
    const resized = new ResizeObserver(look)
    resized.observe(box)
    box.addEventListener('scroll', look, { passive: true })
    const HANDS = ['wheel', 'pointerdown', 'touchstart', 'keydown'] as const
    HANDS.forEach((name) => box.addEventListener(name, byHand, { passive: true, capture: true }))
    return () => {
      resized.disconnect()
      box.removeEventListener('scroll', look)
      HANDS.forEach((name) => box.removeEventListener(name, byHand, { capture: true }))
    }
  }, [list, look])

  return {
    reading,
    isAway,
    goBack: () => {
      pressed.current = null
      toNow(true)
      list.current
        ?.querySelector<HTMLElement>('[aria-current="step"] .ll-mark')
        ?.focus({ preventScroll: true })
    },
    goTo: (act) => {
      pressed.current = act
      setReading(act)
      move(list.current?.querySelector(`[data-act="${act}"]`), UNDER_PX, true)
    }
  }
}
