import { useEffect } from 'react'
import { create } from 'zustand'
import type { LastOwnNumbers, OwnNumbers, WeaponSet } from '../../../../shared/poe2/live'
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

const NOT_NOW: OwnNumbers = { status: 'not-calculated', reason: 'engine-error' }
/** After these the last numbers are of nobody any more: the person took their pieces off. */
const DROPS_LAST: ReadonlySet<string> = new Set(['no-pieces', 'not-known', 'no-build'])

/** `of` names what they are the numbers of; null is still being measured. `last`: the last ones
 *  measured, with the person and the build they are of. */
type Measured = {
  readonly of: string | null
  readonly numbers: OwnNumbers | null
  readonly last?: { readonly who: string; readonly numbers: LastOwnNumbers } | null
}
const NOTHING: Measured = { of: null, numbers: null, last: null }

/** The person's own numbers with each set of weapons. */
export const useOwnNumbers = create<Record<WeaponSet, Measured>>(() => ({
  1: NOTHING,
  2: NOTHING
}))
const keep = (weaponSet: WeaponSet, found: Measured): void =>
  useOwnNumbers.setState((all) => ({ [weaponSet]: { ...all[weaponSet], ...found } }))

const wanted: Record<WeaponSet, string | null> = { 1: null, 2: null }
const asked: Record<WeaponSet, number> = { 1: 0, 2: 0 }

/** Times the person said how they play a skill the app estimates: the same build has other numbers. */
const usePaceTold = create<{ readonly times: number }>(() => ({ times: 0 }))
export const measureWithNewPace = (): void =>
  usePaceTold.setState(({ times }) => ({ times: times + 1 }))

/** What the numbers would be of now, or null while there is nothing to measure. */
export function useOwnNumbersKey(): string | null {
  const character = useLive(({ state }) => state?.character ?? null)
  // Those they marked come with `change`.
  const rewards = useLive(({ state }) => state?.campaign?.rewards.join() ?? null)
  const absent = useLive(({ state }) => state?.campaign?.absent?.join() ?? null)
  const change = useOwnPieces((state) => state.change)
  const whose = useOwnPieces(({ pieces }) => pieces.character)
  const isBuild = usePoe2Preferences((state) => state.character === 'build')
  const build = useBuild(buildMark)
  const isOther = useIsOther()
  const paceTold = usePaceTold(({ times }) => times)
  // Saying whose build it is changes nothing else here, and until then main knows no numbers.
  const who = usePlayed()
  const played = who.is === 'build' ? who.build.id : who.is
  return isBuild && build && !isOther && character?.level && character.taken
    ? JSON.stringify([
        build,
        character.level,
        character.taken,
        change,
        played,
        whose,
        paceTold,
        rewards,
        absent
      ])
    : null
}

/** The build and the character of a key: another level or piece is still the same person. */
function whoIs(key: string): string {
  const [build, , , , played, character] = JSON.parse(key) as readonly unknown[]
  return JSON.stringify([build, played, character])
}

const lastAsked: Record<WeaponSet, string | null> = { 1: null, 2: null }

/** The app was closed since: main still has the last ones of this person. */
async function recall(who: string, weaponSet: WeaponSet): Promise<void> {
  const hasSome = (): boolean => useOwnNumbers.getState()[weaponSet].last?.who === who
  if (lastAsked[weaponSet] === who || hasSome()) {
    return
  }
  lastAsked[weaponSet] = who
  try {
    const numbers = await window.api.poe2Live.lastNumbers(weaponSet)
    if (numbers && lastAsked[weaponSet] === who && !hasSome()) {
      useOwnNumbers.setState((all) => ({
        [weaponSet]: { ...all[weaponSet], last: { who, numbers } }
      }))
    }
  } catch (error) {
    console.error('[poe2] the last own numbers were not read', error)
  }
}

const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms))

async function measure(key: string, weaponSet: WeaponSet): Promise<void> {
  const mine = (asked[weaponSet] += 1)
  // The engine may be busy for long with the game open: the screen stops waiting, and a late answer
  // still counts.
  const late = setTimeout(() => {
    if (wanted[weaponSet] === key && useOwnNumbers.getState()[weaponSet].of !== key) {
      keep(weaponSet, { of: key, numbers: NOT_NOW })
    }
  }, LATE_MS)
  let numbers: OwnNumbers = NOT_NOW
  for (let again = 0; again <= MOST_AGAIN; again += 1) {
    try {
      numbers = await window.api.poe2Live.numbers(weaponSet)
    } catch (error) {
      console.error('[poe2] the own numbers were not measured', error)
      numbers = NOT_NOW
    }
    // One asked later is on its way when main says that this one was replaced.
    if (wanted[weaponSet] !== key || (mine !== asked[weaponSet] && isReplaced(numbers))) {
      clearTimeout(late)
      return
    }
    if (!isReplaced(numbers)) {
      break
    }
    await wait(AGAIN_MS)
  }
  clearTimeout(late)
  if (wanted[weaponSet] === key) {
    keep(weaponSet, {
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
  readonly last?: LastOwnNumbers
}

/** Measures while somebody shows them: with nothing open, playing costs the engine nothing. */
export function useOwnMeasuring(isShown = true, weaponSet: WeaponSet = 1): OwnMeasuring {
  const known = useOwnNumbersKey()
  const key = isShown ? known : null
  const { of, numbers, last } = useOwnNumbers((state) => state[weaponSet])
  useEffect(() => {
    if (key === null) {
      return
    }
    if (useOwnNumbers.getState()[weaponSet].of === key) {
      // Back to what is already measured: the answer still on its way is of something else.
      wanted[weaponSet] = key
      return
    }
    void recall(whoIs(key), weaponSet)
    const timer = setTimeout(() => {
      if (wanted[weaponSet] !== key) {
        wanted[weaponSet] = key
        void measure(key, weaponSet)
      }
    }, WAIT_MS)
    return () => clearTimeout(timer)
  }, [key, weaponSet])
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
