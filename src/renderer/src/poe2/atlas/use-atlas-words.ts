import { useMemo } from 'react'
import {
  textWithin,
  type AtlasNode,
  type AtlasPlan,
  type AtlasPlanOrigin
} from '../../../../shared/poe2/atlas'
import { useText, type TextKey } from '../i18n/use-text'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { useAppWords } from './atlas-recommended'
import type { KeptRoute } from './atlas-saved'

const UNNAMED: Record<AtlasPlanOrigin, TextKey> = {
  own: 'atlasOwnPlan',
  imported: 'atlasImportedPlan',
  chat: 'atlasChatPlan',
  package: 'atlasReadyPlan',
  build: 'atlasBuildPlanName'
}

/** What a route is called; a name that may tell of a hidden thing shows as what it is. */
export function useRouteTitle(): (route: Pick<KeptRoute, 'name' | 'by'>) => string {
  const { t } = useText()
  const say = useAppWords()
  const spoilers = usePoe2Preferences((state) => state.spoilers)
  return ({ name, by }) =>
    textWithin(by === 'app' ? say(name) : name, spoilers) ||
    t(by === 'own' ? 'atlasOwnPlan' : 'atlasChatPlan')
}

export type AtlasWords = {
  /** The game's name or, when it is hidden, which point of the plan it is. */
  pointTitle: (node: AtlasNode, number?: number) => string
  /** A name nobody checked can be a boss's, so without spoilers only the kind of plan shows. */
  planTitle: (plan: Pick<AtlasPlan, 'name' | 'origin'>) => string
  effectLines: (node: AtlasNode) => readonly string[]
}

export function useAtlasWords(): AtlasWords {
  const { t } = useText()
  const spoilers = usePoe2Preferences((state) => state.spoilers)
  return useMemo(
    () => ({
      pointTitle: (node, number) =>
        node.name || (number === undefined ? t('atlasHiddenName') : t('atlasPoint', { n: number })),
      planTitle: ({ name, origin }) => textWithin(name, spoilers) || t(UNNAMED[origin]),
      effectLines: (node) => (node.hides ? [...node.stats, t('atlasHidden')] : node.stats)
    }),
    [t, spoilers]
  )
}
