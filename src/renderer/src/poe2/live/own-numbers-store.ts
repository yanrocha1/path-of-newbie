import { useEffect } from 'react'
import { create } from 'zustand'
import type { OwnNumbers } from '../../../../shared/poe2/live'
import { buildMark, useBuild } from '../build/current-build'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { useLive } from './live-store'
import { useIsOther, usePlayed } from './played'
import { useOwnPieces } from './own-pieces-store'

/** A few points taken one after the other are measured once. */
const WAIT_MS = 1200

/** The person's own numbers. `of` names what they are the numbers of; null is still being measured. */
export const useOwnNumbers = create<{ of: string | null; numbers: OwnNumbers | null }>(() => ({
  of: null,
  numbers: null
}))

let wanted: string | null = null

/** What the numbers would be of now, or null while there is nothing to measure. */
export function useOwnNumbersKey(): string | null {
  const character = useLive(({ state }) => state?.character ?? null)
  const change = useOwnPieces((state) => state.change)
  const isBuild = usePoe2Preferences((state) => state.character === 'build')
  const build = useBuild(buildMark)
  const isOther = useIsOther()
  // Saying whose build it is changes nothing else here, and until then main knows no numbers.
  const who = usePlayed()
  const played = who.is === 'build' ? who.build.id : who.is
  return isBuild && build && !isOther && character?.level && character.taken
    ? JSON.stringify([build, character.level, character.taken, change, played])
    : null
}

async function measure(key: string): Promise<void> {
  let numbers: OwnNumbers
  try {
    numbers = await window.api.poe2Live.numbers()
  } catch (error) {
    console.error('[poe2] the own numbers were not measured', error)
    numbers = { status: 'not-calculated', reason: 'engine-error' }
  }
  // One asked later is on its way when main says that this one was replaced.
  if (wanted === key && !('reason' in numbers && numbers.reason === 'replaced')) {
    useOwnNumbers.setState({ of: key, numbers })
  }
}

/** Measures while somebody shows them: with nothing open, playing costs the engine nothing. */
export function useOwnMeasuring(): { numbers: OwnNumbers | null; isMeasuring: boolean } {
  const key = useOwnNumbersKey()
  const { of, numbers } = useOwnNumbers()
  useEffect(() => {
    if (key === null) {
      return
    }
    if (useOwnNumbers.getState().of === key) {
      // Back to what is already measured: the answer still on its way is of something else.
      wanted = key
      return
    }
    const timer = setTimeout(() => {
      if (wanted !== key) {
        wanted = key
        void measure(key)
      }
    }, WAIT_MS)
    return () => clearTimeout(timer)
  }, [key])
  const isMine = key !== null && of === key
  return { numbers: isMine ? numbers : null, isMeasuring: key !== null && !isMine }
}
