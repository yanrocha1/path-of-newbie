import { useEffect } from 'react'
import { create } from 'zustand'
import type { Poe2CalculatedStats, Poe2CheckUp } from '../../../../shared/poe2/engine'
import { stageKey, useCalculated } from '../build/calculated'
import { LATE_MS } from '../build/late'
import { useBuild } from '../build/current-build'
import { usePoe2Preferences } from '../preferences/preferences-store'

/** One question for each reading of the numbers, however many places of the screen need the answer. */
const asked = new WeakMap<Poe2CalculatedStats, ReturnType<Window['api']['poe2Engine']['checkUp']>>()

function ask(stats: Poe2CalculatedStats): ReturnType<Window['api']['poe2Engine']['checkUp']> {
  const known = asked.get(stats)
  if (known) {
    return known
  }
  const answer = window.api.poe2Engine.checkUp()
  asked.set(stats, answer)
  // Only an answer with numbers is kept: after any other, the next to ask asks again.
  const forget = (): void => void asked.delete(stats)
  answer.then((result) => (result.status === 'calculated' ? undefined : forget()), forget)
  return answer
}

/** The last answer, so that a screen opened again is whole from the start; null: nothing. */
type Answered = { of: Poe2CalculatedStats; checkUp: Poe2CheckUp | null }
const useAnswered = create<{ last: Answered | null }>(() => ({ last: null }))

function tell(of: Poe2CalculatedStats, checkUp: Poe2CheckUp | null): void {
  const { last } = useAnswered.getState()
  // Several places wait for the same answer, and one asked again later may not have it.
  if (last?.of !== of || (checkUp !== null && last.checkUp !== checkUp)) {
    useAnswered.setState({ last: { of, checkUp } })
  }
}

/** What the stage on the screen lacks. It waits for the stage's numbers, so the engine is already on
 *  that stage. `isComing` while an answer is on its way, for the screen to keep its place. */
export function useCheckUpNow(): { checkUp: Poe2CheckUp | null; isComing: boolean } {
  const isBuild = usePoe2Preferences((state) => state.character === 'build')
  const stage = useBuild(({ told, selection }) =>
    told && selection ? stageKey(told.key, selection) : null
  )
  const stats = useCalculated((state) => (state.of === stage ? state.stats : null))
  const isWorking = useCalculated((state) => state.of === stage && state.working)
  const last = useAnswered((state) => state.last)
  useEffect(() => {
    if (!isBuild || !stats) {
      return
    }
    let current = true
    const late = setTimeout(() => tell(stats, null), LATE_MS)
    const answered = (checkUp: Poe2CheckUp | null): void => {
      clearTimeout(late)
      if (current) {
        tell(stats, checkUp)
      }
    }
    ask(stats).then(
      (result) => answered(result.status === 'calculated' ? result.values : null),
      (error: unknown) => {
        console.error('[poe2] the check-up was not read', error)
        answered(null)
      }
    )
    return () => {
      current = false
      clearTimeout(late)
    }
  }, [isBuild, stats])
  const mine = stats && last?.of === stats ? last : null
  return {
    checkUp: isBuild ? (mine?.checkUp ?? null) : null,
    isComing: isBuild && (stats ? mine === null : isWorking)
  }
}

/** Null while nobody knows. */
export const useCheckUp = (): Poe2CheckUp | null => useCheckUpNow().checkUp
