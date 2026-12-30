import { useEffect, useRef, type RefObject } from 'react'

/** Behind something else or below the end of the window, it was not read. */
const READ = 0.9

/** Says once that what is in `place` was in sight, and `onLeft` when the person goes on after that. */
export function useSeen(on: {
  seen: () => void
  left: () => void
}): RefObject<HTMLDivElement | null> {
  const place = useRef<HTMLDivElement>(null)
  const { seen, left } = on
  useEffect(() => {
    let wasSeen = false
    const watch = new IntersectionObserver(
      (entries) => {
        if (entries.some(({ intersectionRatio }) => intersectionRatio >= READ)) {
          wasSeen = true
          seen()
          watch.disconnect()
        }
      },
      { threshold: READ }
    )
    if (place.current) {
      watch.observe(place.current)
    }
    return () => {
      watch.disconnect()
      if (wasSeen) {
        left()
      }
    }
  }, [seen, left])
  return place
}
