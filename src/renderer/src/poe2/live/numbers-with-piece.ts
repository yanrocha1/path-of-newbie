import { useEffect } from 'react'
import { create } from 'zustand'
import type { GoalPlace, OwnNumbers } from '../../../../shared/poe2/live'
import { useOwnMeasuring, useOwnNumbersKey } from './own-numbers-store'

/** Going from piece to piece asks only for the one they stop at. */
const WAIT_MS = 500
const MOST_KEPT = 40

type Known = Extract<OwnNumbers, { status: 'calculated' }>
/** By person and place, so that going back to a piece asks nothing. */
const useKept = create<Readonly<Record<string, Known>>>(() => ({}))

/** The person's numbers as they are and with that one piece of the build on; null until the engine
 *  knows both. `place` null asks nothing. */
export function useNumbersWith(
  place: GoalPlace | null
): { readonly now: Known; readonly withIt: Known } | null {
  const person = useOwnNumbersKey()
  const { numbers } = useOwnMeasuring(place !== null, place?.weaponSet)
  const now = numbers?.status === 'calculated' ? numbers : null
  const asked = place && JSON.stringify(place)
  const key = now && person && asked ? `${person} ${asked}` : null
  const withIt = useKept((kept) => (key === null ? undefined : kept[key]))
  useEffect(() => {
    if (key === null || asked === null || useKept.getState()[key]) {
      return
    }
    const timer = setTimeout(() => {
      window.api.poe2Live
        .numbersWith(JSON.parse(asked) as GoalPlace)
        .then((found) => {
          if (found.status !== 'calculated') {
            return
          }
          const kept = useKept.getState()
          const isFull = Object.keys(kept).length >= MOST_KEPT
          useKept.setState({ ...(isFull ? {} : kept), [key]: found }, true)
        })
        .catch((error: unknown) => {
          console.error('[poe2] the numbers with that piece were not measured', error)
        })
    }, WAIT_MS)
    return () => clearTimeout(timer)
  }, [key, asked])
  return now && withIt ? { now, withIt } : null
}
