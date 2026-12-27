import { useEffect } from 'react'
import { create } from 'zustand'
import type { OwnNumbers } from '../../../../shared/poe2/live'
import { buildMark, useBuild } from '../build/current-build'
import { LATE_MS } from '../build/late'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { useLive } from './live-store'
import { useIsOther, usePlayed } from './played'
import { useOwnPieces } from './own-pieces-store'

/** A few points taken one after the other are measured once. */
const WAIT_MS = 1200

/** Main lets go of a question when another part of the app asks: then it is asked again here. */
const AGAIN_MS = 1500
const MOST_AGAIN = 5

type Known = Extract<OwnNumbers, { status: 'calculated' }>
const NOT_NOW: OwnNumbers = { status: 'not-calculated', reason: 'engine-error' }
/** After these the last numbers are of nobody any more: the person took their pieces off. */
const DROPS_LAST: ReadonlySet<string> = new Set(['no-pieces', 'not-known', 'no-build'])

/** The person's own numbers. `of` names what they are the numbers of; null is still being measured.
 *  `last`: the last ones measured, with the person and the build they are of. */
export const useOwnNumbers = create<{
  of: string | null
  numbers: OwnNumbers | null
  last?: { readonly who: string; readonly numbers: Known } | null
}>(() => ({
  of: null,
  numbers: null,
  last: null
}))

let wanted: string | null = null
let asked = 0

/** What the numbers would be of now, or null while there is nothing to measure. */
export function useOwnNumbersKey(): string | null {
  const character = useLive(({ state }) => state?.character ?? null)
  const change = useOwnPieces((state) => state.change)
  const whose = useOwnPieces(({ pieces }) => pieces.character)
  const isBuild = usePoe2Preferences((state) => state.character === 'build')
  const build = useBuild(buildMark)
  const isOther = useIsOther()
  // Saying whose build it is changes nothing else here, and until then main knows no numbers.
  const who = usePlayed()
  const played = who.is === 'build' ? who.build.id : who.is
  return isBuild && build && !isOther && character?.level && character.taken
    ? JSON.stringify([build, character.level, character.taken, change, played, whose])
    : null
}

/** The build and the character of a key: another level or piece is still the same person. */
function whoIs(key: string): string {
  const [build, , , , played, character] = JSON.parse(key) as readonly unknown[]
  return JSON.stringify([build, played, character])
}

const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms))

async function measure(key: string): Promise<void> {
  asked += 1
  const mine = asked
  // The engine may be busy for long with the game open: the screen stops waiting, and a late answer
  // still counts.
  const late = setTimeout(() => {
    if (wanted === key && useOwnNumbers.getState().of !== key) {
      useOwnNumbers.setState({ of: key, numbers: NOT_NOW })
    }
  }, LATE_MS)
  let numbers: OwnNumbers = NOT_NOW
  for (let again = 0; again <= MOST_AGAIN; again += 1) {
    try {
      numbers = await window.api.poe2Live.numbers()
    } catch (error) {
      console.error('[poe2] the own numbers were not measured', error)
      numbers = NOT_NOW
    }
    // One asked later is on its way when main says that this one was replaced.
    if (wanted !== key || (mine !== asked && isReplaced(numbers))) {
      clearTimeout(late)
      return
    }
    if (!isReplaced(numbers)) {
      break
    }
    await wait(AGAIN_MS)
  }
  clearTimeout(late)
  if (wanted === key) {
    useOwnNumbers.setState({
      of: key,
      numbers: isReplaced(numbers) ? NOT_NOW : numbers,
      ...(numbers.status === 'calculated' && { last: { who: whoIs(key), numbers } })
    })
  }
}

const isReplaced = (numbers: OwnNumbers): boolean =>
  'reason' in numbers && numbers.reason === 'replaced'

export type OwnMeasuring = {
  readonly numbers: OwnNumbers | null
  readonly isMeasuring: boolean
  /** The last numbers of this person, only while there are no newer ones to show in their place. */
  readonly last?: Known
}

/** Measures while somebody shows them: with nothing open, playing costs the engine nothing. */
export function useOwnMeasuring(isShown = true): OwnMeasuring {
  const known = useOwnNumbersKey()
  const key = isShown ? known : null
  const { of, numbers, last } = useOwnNumbers()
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
  const isWithout =
    !isMine || (numbers?.status === 'not-calculated' && !DROPS_LAST.has(numbers.reason))
  const before = key !== null && isWithout && last?.who === whoIs(key) ? last.numbers : null
  return {
    numbers: isMine ? numbers : null,
    isMeasuring: key !== null && !isMine,
    ...(before && { last: before })
  }
}
