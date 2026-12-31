import { useEffect, useState } from 'react'

const MINUTE = 60_000

/** So that "5 min ago" does not stay so. */
export function useEachMinute(): void {
  const [, tick] = useState(0)
  useEffect(() => {
    const timer = setInterval(() => tick((count) => count + 1), MINUTE)
    return () => clearInterval(timer)
  }, [])
}
