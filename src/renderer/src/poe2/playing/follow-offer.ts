import { create } from 'zustand'

/** What turns on following the game. Whoever can read the game puts it here; until then there is
 *  nothing to offer, and no screen speaks of it. */
export const useFollowOffer = create<{ turnOn: (() => void) | null }>(() => ({ turnOn: null }))
