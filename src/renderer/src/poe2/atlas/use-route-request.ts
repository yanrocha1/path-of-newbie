import { create } from 'zustand'
import { atlasWithin, type AtlasPackage } from '../../../../shared/poe2/atlas'
import { useBuild } from '../build/current-build'
import { useShownCharacter } from '../build/shown-character'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { askForRoute, useAiCanAnswer } from './ask-ai'
import { showTree } from './atlas-place'
import { makeByApp } from './atlas-routes'
import { useCurrentAtlas } from './atlas-store'

/** The last route asked for in the tab, and its tree; null for the whole Atlas. It stays while the
 *  person looks at another tree. */
export const useRouteAsked = create<{ sent: string | null; tree: string | null }>(() => ({
  sent: null,
  tree: null
}))

const NEW_UNTIL = 75
const LITTLE_LIFE = 2000

/** A new or fragile character, for the simple start the app makes without an AI. */
function useIsFragile(): boolean {
  const character = useShownCharacter()
  const stats = useBuild((state) => state.build?.savedFileStats.stats)
  const { survival } = useCurrentAtlas().answers.profile
  const life = (stats?.Life ?? 0) + (stats?.EnergyShield ?? 0)
  return (
    !character ||
    character.example === true ||
    survival === 'fragile' ||
    (character.level ?? 0) < NEW_UNTIL ||
    (life > 0 && life < LITTLE_LIFE)
  )
}

export function useRouteRequest(atlas: AtlasPackage): {
  canAsk: boolean
  /** Without an AI to answer, the app makes the route by itself. */
  ask: (text: string, tree: string | null) => void
  make: (tree: string | null) => void
} {
  const spoilers = usePoe2Preferences((state) => state.spoilers)
  const canAsk = useAiCanAnswer()
  const isFragile = useIsFragile()
  const make = (asked: string | null): void => {
    const trees = atlasWithin(atlas, spoilers).filter(({ kind }) => kind === 'mechanic')
    const simple =
      trees.find(({ icon }) => icon === (isFragile ? 'ritual' : 'expedition')) ?? trees[0]
    const tree = asked ?? simple?.id
    if (tree !== undefined) {
      makeByApp(tree)
      showTree(tree)
      useRouteAsked.setState({ sent: null, tree: null })
    }
  }
  const ask = (text: string, tree: string | null): void => {
    if (canAsk) {
      useRouteAsked.setState({ sent: text, tree })
      askForRoute(text)
    } else {
      make(tree)
    }
  }
  return { canAsk, ask, make }
}
