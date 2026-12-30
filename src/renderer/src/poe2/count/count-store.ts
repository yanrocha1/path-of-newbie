import { create } from 'zustand'
import type { CountState } from '../../../../shared/poe2/count'

/** What main says of the count of how many use the app. Null until it said something. */
export const useCount = create<{
  state: CountState | null
  /** What main could not keep on this PC. */
  failed: 'on' | 'off' | null
}>(() => ({ state: null, failed: null }))

const take = (state: CountState): void => useCount.setState({ state })
const warn =
  (what: string) =>
  (error: unknown): void =>
    console.error(`[poe2] the count ${what}`, error)

export function watchCount(): () => void {
  const { poe2Count } = window.api
  const stop = poe2Count.onChanged(take)
  void poe2Count.get().then(take, warn('did not answer'))
  return stop
}

export async function turnCount(on: boolean): Promise<void> {
  try {
    take(await window.api.poe2Count.setOn(on))
    useCount.setState({ failed: null })
  } catch (error) {
    warn('was not changed')(error)
    useCount.setState({ failed: on ? 'on' : 'off' })
    await window.api.poe2Count.get().then(take, warn('did not answer'))
  }
}

export const countWasShown = (): void =>
  void window.api.poe2Count.shown().catch(warn('was not told as shown'))
export const closeCountNotice = (): void =>
  void window.api.poe2Count.close().catch(warn('was not closed'))
