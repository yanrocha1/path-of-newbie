import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { isMotionOff } from '../motion/motion'

/** Less than this under the hand is still a click. */
const DRAG_PX = 5
/** Farther than this from where the road stops by itself, the person chose to look there. */
const AWAY_PX = 24

const placeOf = (roadRef: HTMLElement, stop: HTMLElement): number => {
  const middle = stop.offsetLeft + (stop.offsetWidth - roadRef.clientWidth) / 2
  return Math.max(0, Math.min(middle, roadRef.scrollWidth - roadRef.clientWidth))
}

/** Moves the road under the hand and the wheel, and by itself to the next step: never during a drag,
 *  nor while the person looks at another part of it. */
export function useRoadHand(
  roadRef: RefObject<HTMLDivElement | null>,
  /** What is on the roadRef, the stop it goes to, and whether that one may call for it. */
  told: { readonly shown: string; readonly stop: string | null; readonly follows: boolean }
): { readonly isAway: boolean; readonly goBack: () => void } {
  const { shown, stop, follows } = told
  const [isAway, setAway] = useState(false)
  const now = useRef({ away: false, dragging: false, stop, follows })
  const setAwayNow = useCallback((away: boolean) => {
    now.current.away = away
    setAway(away)
  }, [])

  const walk = useCallback(
    (smooth: boolean) => {
      const box = roadRef.current
      const { stop: id } = now.current
      const target = id && box?.querySelector<HTMLElement>(`[data-step="${CSS.escape(id)}"]`)
      box?.scrollTo({
        left: target ? placeOf(box, target) : 0,
        behavior: smooth && !isMotionOff() ? 'smooth' : 'instant'
      })
    },
    [roadRef]
  )

  useLayoutEffect(() => {
    now.current.stop = stop
    now.current.follows = follows
  })
  // Another road begins at its own place, and nobody is away from it yet.
  useLayoutEffect(() => {
    setAwayNow(false)
    walk(false)
  }, [shown, walk, setAwayNow])
  const before = useRef(stop)
  useEffect(() => {
    if (before.current !== stop) {
      before.current = stop
      if (follows && !now.current.away && !now.current.dragging) {
        walk(true)
      }
    }
  }, [stop, follows, walk])

  // oxlint-disable-next-line react-doctor/effect-needs-cleanup -- `ending` is cleared with the rest.
  useEffect(() => {
    const box = roadRef.current
    if (!box) {
      return undefined
    }
    let ending: ReturnType<typeof setTimeout> | undefined
    let from: { x: number; left: number; id: number } | null = null
    const look = (): void => {
      const { stop: id } = now.current
      const target = id && box.querySelector<HTMLElement>(`[data-step="${CSS.escape(id)}"]`)
      setAwayNow(Math.abs(box.scrollLeft - (target ? placeOf(box, target) : 0)) > AWAY_PX)
    }
    const down = (event: PointerEvent): void => {
      if (event.pointerType === 'mouse' && event.button === 0) {
        from = { x: event.clientX, left: box.scrollLeft, id: event.pointerId }
      }
    }
    const move = (event: PointerEvent): void => {
      if (!from) {
        return
      }
      const way = event.clientX - from.x
      if (!now.current.dragging && Math.abs(way) > DRAG_PX) {
        now.current.dragging = true
        box.dataset.dragging = ''
        box.setPointerCapture(from.id)
      }
      if (now.current.dragging) {
        box.scrollLeft = from.left - way
      }
    }
    const up = (): void => {
      from = null
      if (now.current.dragging) {
        look()
        // After the click that ends the drag, which is no click on a step.
        ending = setTimeout(() => {
          now.current.dragging = false
          delete box.dataset.dragging
        })
      }
    }
    const click = (event: MouseEvent): void => {
      if (now.current.dragging) {
        event.preventDefault()
        event.stopPropagation()
      }
    }
    const wheel = (event: WheelEvent): void => {
      const screen = box.closest('.content')
      const pageScrolls = screen !== null && screen.scrollHeight > screen.clientHeight + 1
      const sideways = event.deltaX !== 0 || event.shiftKey
      if (box.scrollWidth <= box.clientWidth || (pageScrolls && !sideways)) {
        return
      }
      event.preventDefault()
      box.scrollLeft += event.deltaX || event.deltaY
      look()
    }
    // The keyboard and a finger move it without passing here.
    const settled = (): void => {
      if (box.matches(':focus-within, :active') || now.current.away) {
        look()
      }
    }
    const resized = new ResizeObserver(() => {
      if (!now.current.away && !now.current.dragging) {
        walk(false)
      }
    })
    resized.observe(box)
    box.addEventListener('pointerdown', down)
    box.addEventListener('pointermove', move)
    box.addEventListener('pointerup', up)
    box.addEventListener('pointercancel', up)
    box.addEventListener('touchend', look)
    box.addEventListener('click', click, true)
    box.addEventListener('wheel', wheel, { passive: false })
    box.addEventListener('scrollend', settled)
    return () => {
      clearTimeout(ending)
      resized.disconnect()
      box.removeEventListener('pointerdown', down)
      box.removeEventListener('pointermove', move)
      box.removeEventListener('pointerup', up)
      box.removeEventListener('pointercancel', up)
      box.removeEventListener('touchend', look)
      box.removeEventListener('click', click, true)
      box.removeEventListener('wheel', wheel)
      box.removeEventListener('scrollend', settled)
    }
  }, [roadRef, walk, setAwayNow])

  return {
    isAway,
    goBack: () => {
      setAwayNow(false)
      walk(true)
    }
  }
}
