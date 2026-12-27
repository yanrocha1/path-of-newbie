import { useMemo } from 'react'
import type { AtlasPackage, AtlasPlan, AtlasText } from '../../../../shared/poe2/atlas'
import {
  appWordsIn,
  MAIN_NAME,
  mainTreeOf,
  recommendedPlan,
  type AppLanguage,
  type NowInTree
} from '../../../../shared/poe2/atlas-tools/ready-routes'
import { formerNames } from '../../../../shared/poe2/atlas-tools/atlas-words'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { useAtlasData } from './atlas-data'
import type { TreeState } from './atlas-saved'
import type { KeptAtlas } from './atlas-whose'

// Everybody fills the whole main tree, so its route is there from the start, with nobody asking. It is
// written on this PC only once the person does something with it.

let last: { of: AtlasPackage; language: AppLanguage; plan: AtlasPlan | null } | undefined

function fresh(of: AtlasPackage, language: AppLanguage): AtlasPlan | null {
  if (last?.of !== of || last.language !== language) {
    last = { of, language, plan: recommendedPlan(of, language) }
  }
  return last.plan
}

/** The recommended order for who has these points; null in an Atlas of another version. */
export function recommendedNow(now?: NowInTree): AtlasPlan | null {
  const english = useAtlasData.getState().both?.en
  const { language } = usePoe2Preferences.getState()
  return !english ? null : now ? recommendedPlan(english, language, now) : fresh(english, language)
}

export function useRecommended(): AtlasPlan | null {
  const english = useAtlasData((state) => state.both?.en)
  const language = usePoe2Preferences((state) => state.language)
  return useMemo(() => (english ? fresh(english, language) : null), [english, language])
}

/** Says what the app wrote in a route in the language the app is in now. */
export function useAppWords(): (text: AtlasText) => AtlasText {
  const both = useAtlasData((state) => state.both)
  const atlas = useAtlasData((state) => state.atlas)
  const language = usePoe2Preferences((state) => state.language)
  return useMemo(() => {
    const all = both ? [...both.pt.trees, ...both.en.trees] : []
    const trees = (atlas?.trees ?? []).map(({ id, name, icon }) => ({
      now: name.text,
      names: [
        ...all.flatMap((tree) => (tree.id === id ? [tree.name.text] : [])),
        ...formerNames(icon)
      ]
    }))
    return appWordsIn(language, trees)
  }, [both, atlas, language])
}

export const isRecommended = ({ name, origin }: AtlasPlan): boolean =>
  origin === 'build' && (name.text === MAIN_NAME.pt || name.text === MAIN_NAME.en)

/** Only for who never did anything in the main tree: whoever has points or a route keeps them. */
export function withRecommended(atlas: KeptAtlas, tree: string, state: TreeState): TreeState {
  const english = useAtlasData.getState().both?.en
  const isUntouched =
    state.plan === null &&
    state.placed.length === 0 &&
    state.past.length === 0 &&
    atlas.route === undefined
  if (!english || !isUntouched || mainTreeOf(english)?.id !== tree) {
    return state
  }
  const plan = recommendedNow()
  return plan ? { ...state, plan } : state
}
