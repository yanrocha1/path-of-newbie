import { useEffect } from 'react'
import { create } from 'zustand'

/** How many answers on the screen are saying that the plan ran out. */
export const useLimitTold = create<{ answers: number }>(() => ({ answers: 0 }))

/** While an answer says it, with its return and the ways on, the notice above does not repeat it. */
export function useTellsLimit(telling: boolean): void {
  useEffect(() => {
    if (!telling) {
      return undefined
    }
    useLimitTold.setState(({ answers }) => ({ answers: answers + 1 }))
    return () => useLimitTold.setState(({ answers }) => ({ answers: answers - 1 }))
  }, [telling])
}
