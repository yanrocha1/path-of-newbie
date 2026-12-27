import { create } from 'zustand'
import { NO_VALUES, type LastValuesState } from '../../../../shared/poe2/copied-item'

/** The last items that had a value, as main keeps them. */
export const useLastValues = create<LastValuesState>(() => NO_VALUES)

const take = (state: LastValuesState): void => useLastValues.setState({ ...NO_VALUES, ...state })

export function watchLastValues(): () => void {
  const { poe2LastValues } = window.api
  const stop = poe2LastValues.onChanged(take)
  void poe2LastValues
    .get()
    .then(take, (error: unknown) => console.error('[poe2] the last values did not answer', error))
  return stop
}

export function searchAgain(id: string): void {
  window.api.poe2LastValues
    .searchAgain(id)
    .catch((error: unknown) => console.error('[poe2] the value was not looked for again', error))
}
