import { create } from 'zustand'
import { useLive } from '../live/live-store'

/** Dying again and again at the same place brings the offer back only after this long. */
const QUIET_MS = 10 * 60_000

/** `answered`: the last death the person was done with. Only while the app is open. */
export const useFallen = create<{ answered: string | null; open: boolean }>(() => ({
  answered: null,
  open: false
}))

const timeOf = (death: string): number => Date.parse(death.replaceAll('/', '-').replace(' ', 'T'))

/** One offer, however many deaths: null when there is nothing to offer. */
export const isOffered = (death: string | undefined, answered: string | null): boolean =>
  death !== undefined &&
  (answered === null || Math.abs(timeOf(death) - timeOf(answered)) >= QUIET_MS)

// Help opened for a death that is over must not open by itself for the next one.
useLive.subscribe(({ state }) => {
  if (state?.death === undefined && useFallen.getState().open) {
    useFallen.setState({ open: false })
  }
})

export const openFallen = (): void => useFallen.setState({ open: true })
export const endFallen = (death: string): void =>
  useFallen.setState({ answered: death, open: false })
