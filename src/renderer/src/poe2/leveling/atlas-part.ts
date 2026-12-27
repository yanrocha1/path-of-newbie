import { create } from 'zustand'

/** Inside the Atlas: its map, or the road, with the endgame and the campaign behind it. */
export type AtlasPart = 'map' | 'road'
export const useAtlasPart = create<{ part: AtlasPart }>(() => ({ part: 'map' }))
export const showAtlasPart = (part: AtlasPart): void => useAtlasPart.setState({ part })
