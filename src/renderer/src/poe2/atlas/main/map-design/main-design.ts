import { create } from 'zustand'

/** `map`: the other proposal, a big map with a card beside the point. Only its proof pages turn it on. */
export const useMainDesign = create<{ design: 'map' | null }>(() => ({ design: null }))
