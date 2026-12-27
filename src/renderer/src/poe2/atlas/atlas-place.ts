import { create } from 'zustand'
import { updatePreferences, usePoe2Preferences } from '../preferences/preferences-store'
import { useShellPlace } from '../shell/shell-place'

/** The tree on the map; null for the main one. */
export const useAtlasPlace = create<{ tree: string | null }>(() => ({ tree: null }))

export const showTree = (tree: string): void => useAtlasPlace.setState({ tree })

/** Opens the Atlas tab at the tree a route is about. */
export function showAtlas(tree: string | undefined): void {
  if (tree) {
    showTree(tree)
  }
  if (usePoe2Preferences.getState().panelHidden) {
    updatePreferences({ panelHidden: false })
  }
  useShellPlace.setState({ tab: 'atlas', view: 'tabs' })
}
