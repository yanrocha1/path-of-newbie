import { useEffect } from 'react'
import { POE2_APP_IDENTITY } from '../../../../shared/poe2/app-identity'
import { useCopiedItem } from '../copied-item/copied-item-store'
import { useCopiedKnown } from '../live/play-beside'
import { useLive } from '../live/live-store'
import { readPicturesSetting, usePicturesSetting } from '../pictures/pictures-setting'
import { askHelp, useSessionHelp } from '../session-help/session-help-store'
import { useWindows } from '../windows/windows-store'
import type { Known } from './things'

/** Asks main for the ones nobody asked for yet, as in the first run. */
export function useKnownThings(): Known {
  const live = useLive(({ state }) => state)
  const copied = useCopiedItem(({ state }) => state)
  const over = useWindows(({ state }) => state?.over.on ?? null)
  const filter = useSessionHelp(({ state }) => state?.filter ?? null)
  const pictures = usePicturesSetting(({ on }) => on)
  useCopiedKnown()
  useEffect(() => {
    if (useWindows.getState().state === null) {
      window.api.poe2Windows.get().then(
        (state) => useWindows.setState({ state }),
        (error: unknown) => console.error('[poe2] the windows did not answer', error)
      )
    }
    if (POE2_APP_IDENTITY.gamePictures && usePicturesSetting.getState().on === null) {
      void readPicturesSetting()
    }
  }, [])
  return {
    live,
    copied,
    over,
    filter,
    pictures: POE2_APP_IDENTITY.gamePictures ? pictures : 'absent'
  }
}

/** The filter's row says which filter of theirs goes under it, or that there is no folder yet. */
export function useFilterLook(): void {
  useEffect(() => void askHelp((api) => api.look()), [])
}
