import { create } from 'zustand'
import type { FilterTrouble, SessionHelp } from '../../../../shared/poe2/session-help'

/** `state`: the filter and the reminder as main tells them; null until it does. `seenTrouble`: the one
 *  the person already closed. */
export const useSessionHelp = create<{
  state: SessionHelp | null
  seenTrouble: FilterTrouble | null
}>(() => ({ state: null, seenTrouble: null }))

const take = (state: SessionHelp): void =>
  useSessionHelp.setState(({ seenTrouble }) => ({
    state,
    // The same one again, after it worked, is news.
    seenTrouble: state.filter.trouble === seenTrouble ? seenTrouble : null
  }))

export function watchSessionHelp(): () => void {
  const { poe2SessionHelp } = window.api
  const stop = poe2SessionHelp.onChanged(take)
  void poe2SessionHelp
    .get()
    .then(take, (error: unknown) => console.error('[poe2] the filter did not answer', error))
  return stop
}

/** False when it could not be done; the screen keeps what main last said. */
export async function askHelp(
  what: (api: typeof window.api.poe2SessionHelp) => Promise<SessionHelp>
): Promise<boolean> {
  try {
    take(await what(window.api.poe2SessionHelp))
    return true
  } catch (error) {
    console.error('[poe2] the filter or the reminder was not changed', error)
    return false
  }
}
