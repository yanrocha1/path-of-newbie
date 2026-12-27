import { useMemo } from 'react'
import { wornItem } from '../../../../shared/poe2/build/build-view'
import { isUncounted, uncountedRewards } from '../../../../shared/poe2/build/campaign-rewards'
import { ITEM_SLOTS, type ItemSlot } from '../../../../shared/poe2/highlight-targets'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { useBuild } from './current-build'
import { charmPlaces, charmsInBelt } from './item-look'
import { EXAMPLE_WORN } from './shown-pieces'

const FLASKS = ['lifeFlask', 'manaFlask'] as const satisfies readonly ItemSlot[]
const CHARMS = ['charm1', 'charm2', 'charm3'] as const satisfies readonly ItemSlot[]

type BeltPlaces = {
  readonly slots: readonly ItemSlot[]
  readonly charmsLeftOut: number
  /** The file marks no campaign reward that gives room, so there may be more than the engine counts. */
  readonly maybeMore: boolean
}

/** The belt's places: two flasks and as many charms as the engine says that fit; null before that. */
export function useBeltPlaces(charmLimit: number | null): BeltPlaces {
  const source = usePoe2Preferences((state) => state.character)
  const build = useBuild((state) => state.build)
  const selection = useBuild((state) => state.selection)
  return useMemo(() => {
    if (source !== 'build' || !build || !selection) {
      const open = CHARMS.filter((slot) => EXAMPLE_WORN[slot].image !== 'locked')
      return { slots: [...FLASKS, ...open], charmsLeftOut: 0, maybeMore: false }
    }
    const worn = ITEM_SLOTS.flatMap((slot) => wornItem(build, selection, slot) ?? [])
    const { places, leftOut } = charmsInBelt(
      CHARMS,
      (slot) => wornItem(build, selection, slot) !== null,
      charmLimit,
      charmPlaces(worn)
    )
    return {
      slots: [...FLASKS, ...places],
      charmsLeftOut: leftOut,
      maybeMore: isUncounted(uncountedRewards(build, selection), 'charms')
    }
  }, [source, build, selection, charmLimit])
}
