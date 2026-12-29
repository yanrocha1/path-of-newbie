import { create } from 'zustand'

/** Somebody asked for the last values from another tab: the tab opens them and forgets it. */
export const useShopPlace = create<{ showsValues: boolean }>(() => ({ showsValues: false }))
