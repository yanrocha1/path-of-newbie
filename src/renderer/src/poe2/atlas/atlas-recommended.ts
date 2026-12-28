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
import { gearAttribute } from '../../../../shared/poe2/atlas-tools/gear-attribute'
import type { AboutPlayer } from '../../../../shared/poe2/atlas-tools/recommended-options'
import { useBuild } from '../build/current-build'
import { usePrices } from '../prices/prices-store'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { useAtlasData } from './atlas-data'
import type { TreeState } from './atlas-saved'
import type { KeptAtlas } from './atlas-whose'
import { isHandRoute } from './league-routes'

// Everybody fills the whole main tree, so its route is there from the start, with nobody asking. It is
// written on this PC only once the person does something with it.

type For = Omit<AboutPlayer, 'now'> & { readonly of: AtlasPackage; readonly language: AppLanguage }
let last: (For & { readonly plan: AtlasPlan | null }) | undefined

function fresh(asked: For): AtlasPlan | null {
  const { of, language, prices, attribute } = asked
  if (
    last?.of !== of ||
    last.language !== language ||
    last.prices !== prices ||
    last.attribute !== attribute
  ) {
    const about = { prices, attribute, now: Date.now() }
    last = { ...asked, plan: recommendedPlan(of, language, undefined, about) }
  }
  return last.plan
}

/** What decides an option and the app already has: its prices, and the gear of the build in use. */
export function aboutPlayer(): AboutPlayer {
  const { build, selection } = useBuild.getState()
  const { prices } = usePrices.getState()
  return { prices, attribute: gearAttribute(build, selection?.itemSetId), now: Date.now() }
}

/** The recommended order for who has these points; null in an Atlas of another version. */
export function recommendedNow(now?: NowInTree): AtlasPlan | null {
  const english = useAtlasData.getState().both?.en
  const { language } = usePoe2Preferences.getState()
  const about = aboutPlayer()
  if (!english) {
    return null
  }
  return now
    ? recommendedPlan(english, language, now, about)
    : fresh({ of: english, language, prices: about.prices, attribute: about.attribute })
}

export function useRecommended(): AtlasPlan | null {
  const english = useAtlasData((state) => state.both?.en)
  const language = usePoe2Preferences((state) => state.language)
  const prices = usePrices((state) => state.prices)
  const attribute = useBuild(({ build, selection }) => gearAttribute(build, selection?.itemSetId))
  return useMemo(
    () => (english ? fresh({ of: english, language, prices, attribute }) : null),
    [english, language, prices, attribute]
  )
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
    (atlas.route === undefined || isHandRoute(atlas.route))
  if (!english || !isUntouched || mainTreeOf(english)?.id !== tree) {
    return state
  }
  const plan = recommendedNow()
  return plan ? { ...state, plan } : state
}
