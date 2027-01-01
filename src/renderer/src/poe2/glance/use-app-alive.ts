import { useEffect, useState } from 'react'

const ASK_MS = 2000
const ANSWER_MS = 3000

/** The app closes this window, so one that stopped answering would leave it over the game for good: then
 *  nothing is drawn until it answers. Runs only while something that stays is shown. */
export function useAppAlive(): boolean {
  const [isAlive, setAlive] = useState(true)
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    let isGone = false
    const ask = (): void => {
      const late = setTimeout(() => setAlive(false), ANSWER_MS)
      void globalThis.poe2Glance
        .look()
        .then(() => !isGone && setAlive(true))
        .catch(() => {})
        .finally(() => {
          clearTimeout(late)
          if (!isGone) {
            timer = setTimeout(ask, ASK_MS)
          }
        })
    }
    timer = setTimeout(ask, ASK_MS)
    return () => {
      isGone = true
      clearTimeout(timer)
    }
  }, [])
  return isAlive
}
