import { useEffect, useRef, type RefObject } from 'react'
import { countWasShown } from './count-store'

/** Folded, behind another notice or below the end of the window, it was not read. */
const READ = 0.9

/** Tells main once, when what is in `place` was in sight. `seen` says whether it was. */
export function useCountSeen(): {
  place: RefObject<HTMLDivElement | null>
  seen: RefObject<boolean>
} {
  const place = useRef<HTMLDivElement>(null)
  const seen = useRef(false)
  useEffect(() => {
    const watch = new IntersectionObserver(
      (entries) => {
        if (entries.some(({ intersectionRatio }) => intersectionRatio >= READ)) {
          seen.current = true
          countWasShown()
          watch.disconnect()
        }
      },
      { threshold: READ }
    )
    if (place.current) {
      watch.observe(place.current)
    }
    return () => watch.disconnect()
  }, [])
  return { place, seen }
}
