import { create } from 'zustand'

/** The steps whose place the person asked to see with spoilers off, until the app closes. Only for the
 *  screens: the AI is never told. */
export const useShownPlaces = create<{ readonly steps: ReadonlySet<string> }>(() => ({
  steps: new Set()
}))

export const showPlaceOf = (step: string): void =>
  useShownPlaces.setState(({ steps }) => ({ steps: new Set([...steps, step]) }))
