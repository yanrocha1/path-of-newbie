import { useEffect } from 'react'
import { create } from 'zustand'
import type { WeaponSet } from '../../../../shared/poe2/live'
import type { Poe2Build } from '../../../../shared/poe2/build'
import type { BuildSelection } from '../../../../shared/poe2/build/build-view'
import { engineSelection } from '../../../../shared/poe2/build/phases'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { calculate, NOTHING, stageKey, useCalculated, type Calculated } from './calculated'
import { useBuild } from './current-build'
import { LATE_MS } from './late'
import { weaponsInstead } from './weapons-counted'

/** The numbers of the stage on the screen with the weapons that are not in hand. Apart, because the
 *  check-up, the AI and the rest speak of the build as it is saved. */
const useOther = create<Calculated>(() => NOTHING)

const lastOf = (
  { last }: Calculated,
  buildKey: string | undefined,
  weaponSet: WeaponSet | undefined
): Calculated['last'] =>
  last?.buildKey === buildKey && last?.weaponSet === weaponSet ? last : null

let latest = 0

async function calculateOther(
  buildKey: string,
  build: Poe2Build,
  selection: BuildSelection
): Promise<void> {
  const turn = ++latest
  const of = stageKey(buildKey, selection)
  const { weaponSet } = selection
  useOther.setState((before) => ({
    ...NOTHING,
    of,
    working: true,
    last: lastOf(before, buildKey, weaponSet)
  }))
  const late = setTimeout(() => {
    if (turn === latest) {
      useOther.setState({ working: false, isFailed: true })
    }
  }, LATE_MS)
  const result = await window.api.poe2Engine
    .numbersAt({ ...engineSelection(build, selection), weaponSet })
    .catch((error: unknown) => {
      console.error('[poe2] the numbers of the other weapons were not calculated', error)
      return null
    })
  clearTimeout(late)
  if (turn !== latest) {
    return
  }
  const stats = result?.status === 'calculated' ? result.values : null
  useOther.setState({
    of,
    stats,
    ...(stats && { last: { buildKey, weaponSet, stats } }),
    working: false,
    isShortOfMemory: result?.status === 'not-calculated' && result.reason === 'low-memory',
    isFailed: !stats
  })
}

/** Which numbers the screen shows, with the weapons of `weaponSet`; by default those in hand. */
export function useCalculatedWith(weaponSet?: WeaponSet): Calculated & {
  /** The stage they have to be of. */
  readonly stage: string | null
  readonly again: () => void
} {
  const inHand = useCalculated()
  const other = useOther()
  const isBuild = usePoe2Preferences((state) => state.character === 'build')
  const build = useBuild((state) => state.build)
  const key = useBuild((state) => state.told?.key)
  const selection = useBuild((state) => state.selection)
  const isOther =
    weaponSet !== undefined &&
    selection !== null &&
    (weaponSet !== selection.weaponSet ||
      weaponsInstead(inHand.stats ?? inHand.last?.stats, weaponSet) !== null)
  useEffect(() => {
    if (!isOther || !isBuild || !build || !key || !selection) {
      return
    }
    const wanted = { ...selection, weaponSet }
    if (useOther.getState().of !== stageKey(key, wanted)) {
      void calculateOther(key, build, wanted)
    }
  }, [isOther, isBuild, build, key, selection, weaponSet])
  const wanted = selection && { ...selection, weaponSet: weaponSet ?? selection.weaponSet }
  const stage = key && wanted ? stageKey(key, wanted) : null
  return {
    ...(isOther ? other : inHand),
    // Until the question is asked, the answer kept is of something else.
    ...(isOther &&
      other.of !== stage && {
        ...NOTHING,
        of: stage,
        working: true,
        last: lastOf(other, key, weaponSet)
      }),
    stage,
    again: () => {
      if (build && key && wanted) {
        void (isOther ? calculateOther : calculate)(key, build, wanted)
      }
    }
  }
}
