import { useEffect } from 'react'
import { create } from 'zustand'
import { turnCopiedItem, useCopiedItem } from '../copied-item/copied-item-store'
import { openSettings } from '../settings/settings-place'
import { letAiKnow, useLive } from './live-store'

/** `turnedOn`: the person just turned something on, and was not yet told what the app saw. */
export const useBeside = create<{ turnedOn: boolean }>(() => ({ turnedOn: false }))

export type Beside = {
  readonly follow: boolean
  readonly copy: boolean
}

/** Which of them came on by themselves and the person was not told of yet. */
export function useBesideUntold(): Beside {
  const follow = useLive(({ state }) => state?.on === true && state.untold === true)
  const copy = useCopiedItem(({ state }) => state?.on === true && state.untold === true)
  return { follow, copy }
}

/** In the first run nobody else has asked yet. */
export function useCopiedKnown(): void {
  useEffect(() => {
    if (useCopiedItem.getState().state === null) {
      window.api.poe2CopiedItem.get().then(
        (state) => useCopiedItem.setState({ state }),
        (error: unknown) => console.error('[poe2] the copied item did not answer', error)
      )
    }
  }, [])
}

/** They were told: it is kept as their own choice, and only now may the AI be told of the character. */
export function besideTold(): void {
  const live = useLive.getState().state
  const copied = useCopiedItem.getState().state
  if (live?.on && live.untold) {
    void letAiKnow(true)
  }
  if (copied?.on && copied.untold) {
    void turnCopiedItem(true)
  }
  useBeside.setState({ turnedOn: false })
}

/** The button says what will be read. On and not working, or not turned on, Settings says why. */
export function turnCopyOn(): void {
  if (useCopiedItem.getState().state?.on) {
    openSettings('general')
    return
  }
  void turnCopiedItem(true).then((done) => {
    if (done) {
      useBeside.setState({ turnedOn: true })
    } else {
      openSettings('general')
    }
  })
}
