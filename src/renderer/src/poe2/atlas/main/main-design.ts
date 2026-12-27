import { create } from 'zustand'

/** `map`: the big map with a card beside the point. `steps`: one part at a time with a guide. */
export type MainDesign = 'map' | 'steps'

/** Two proposals for the main tree. Until one is chosen only the proof pages turn them on, and the
 *  app shows the screen it had. */
export const useMainDesign = create<{ design: MainDesign | null }>(() => ({ design: null }))
