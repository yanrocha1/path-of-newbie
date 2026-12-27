import { useMemo } from 'react'
import { create } from 'zustand'
import type { BuildSelection } from '../../../../shared/poe2/build/build-view'
import type { ItemSlot } from '../../../../shared/poe2/highlight-targets'
import {
  goalItemIn,
  hasSecondSet,
  ownPieceIn,
  stillToChange,
  type WeaponSet
} from '../../../../shared/poe2/live'
import type { GearOf } from '../../../../shared/poe2/windows/playing-gear'
import { useOwnPieces } from '../live/own-pieces-store'
import { useIsOther } from '../live/played'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { useBuild } from './current-build'

/** What the person chose to look at; null until they do. The same in every screen. */
const useChosen = create<{ whose: GearOf | null; weaponSet: WeaponSet | null }>(() => ({
  whose: null,
  weaponSet: null
}))

export const showGearOf = (whose: GearOf): void => useChosen.setState({ whose })
export const showWeaponSet = (weaponSet: WeaponSet): void => useChosen.setState({ weaponSet })

export type GearView = {
  /** What to show: the person's as soon as there is any. */
  readonly whose: GearOf
  readonly hasOwn: boolean
  readonly weaponSet: WeaponSet
  readonly hasSecond: boolean
  /** Places where the person's piece is not yet the one the build names. */
  readonly toChange: ReadonlySet<ItemSlot>
}

const NONE: ReadonlySet<ItemSlot> = new Set()

/** `stage`: the one of the build to compare with, when it is not the one on the screen. */
export function useGearView(stage?: BuildSelection | null): GearView {
  const isBuild = usePoe2Preferences((state) => state.character === 'build')
  const build = useBuild((state) => state.build)
  const shown = useBuild((state) => state.selection)
  const kept = useOwnPieces(({ pieces }) => pieces.worn)
  const isOther = useIsOther()
  const { whose, weaponSet: asked } = useChosen()
  const selection = stage ?? shown
  return useMemo(() => {
    const worn = isBuild ? kept : []
    const hasOwn = worn.length > 0
    const hasSecond = isBuild && hasSecondSet(build, selection, worn)
    const inHand = selection?.weaponSet ?? 1
    const weaponSet = hasSecond ? (asked ?? inHand) : inHand
    return {
      whose: hasOwn ? (whose ?? 'own') : 'goal',
      hasOwn,
      weaponSet,
      hasSecond,
      // With another character in play, this build asks nothing of these pieces.
      toChange:
        hasOwn && build && selection && !isOther
          ? stillToChange(
              (slot) => ownPieceIn(worn, weaponSet, slot),
              (slot) => goalItemIn(build, selection, weaponSet, slot)
            )
          : NONE
    }
  }, [isBuild, build, selection, kept, isOther, whose, asked])
}
