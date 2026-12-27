import type { AtlasPackage, AtlasPlan, AtlasStep, AtlasText } from '../atlas/atlas-types'
import { makeRoute, type RouteAsked } from './route-maker'
import {
  optionPicker,
  priceReasonIn,
  REASONS,
  type AboutPlayer,
  type AppLanguage
} from './recommended-options'
import { OPENS_LAST, RECOMMENDED_MAIN } from './recommended-order'

// The routes the app makes by itself, with no AI: the order for the main tree and one whole mechanic.

export type { AppLanguage } from './recommended-options'

const own = (text: string): AtlasText => ({ text, safe: true })

export const MAIN_NAME: Record<AppLanguage, string> = {
  pt: 'Ordem recomendada',
  en: 'Recommended order'
}

export const mechanicName = (language: AppLanguage, tree: string): string =>
  language === 'pt' ? `Rota de ${tree}` : `${tree} route`

/** A route is kept with its words in the language of that day: those the app itself wrote are said in
 *  the one it is in now, and all others stay. `trees`: each mechanic's name now, and all it may have. */
export function appWordsIn(
  language: AppLanguage,
  trees: readonly { readonly now: string; readonly names: readonly string[] }[]
): (text: AtlasText) => AtlasText {
  const said = new Map<string, string>()
  for (const own of [MAIN_NAME, ...REASONS]) {
    said.set(own.pt, own[language]).set(own.en, own[language])
  }
  for (const { now, names } of trees) {
    for (const name of names) {
      const own = mechanicName(language, now)
      said.set(mechanicName('pt', name), own).set(mechanicName('en', name), own)
    }
  }
  return (text) => {
    const own = said.get(text.text) ?? priceReasonIn(language, text.text) ?? undefined
    return own === undefined ? text : { ...text, text: own }
  }
}

type Tree = AtlasPackage['trees'][number]
export type NowInTree = {
  readonly placed: readonly number[]
  readonly options: Readonly<Record<string, string>>
}

export const mainTreeOf = ({ trees }: AtlasPackage): Tree | undefined =>
  trees.find(({ kind }) => kind === 'main')

/** What the recommendation asks of a route in the main tree, and its names this Atlas does not have.
 *  `english`: the same Atlas in the language of that list. */
export function recommendedIn(
  english: Tree,
  language: AppLanguage,
  placed: readonly number[] = [],
  about?: AboutPlayer
): Required<Pick<RouteAsked, 'inOrder' | 'pick' | 'late'>> & {
  readonly missing: readonly string[]
} {
  const byName = new Map(Object.values(english.nodes).map(({ id, name }) => [name.text, id]))
  const idsOf = (names: readonly string[]): readonly number[] =>
    names.flatMap((name) => byName.get(name) ?? [])
  return {
    inOrder: idsOf(RECOMMENDED_MAIN).map((point) => ({ point })),
    pick: optionPicker(english, language, placed, about),
    late: new Set(idsOf(OPENS_LAST)),
    missing: RECOMMENDED_MAIN.filter((name) => !byName.has(name))
  }
}

const GIVES =
  /\b(?:additional|increased|more|extra|chance|greater|upgrade[ds]?)\b.*\b(?:drops?|dropped|found|rewards?|quantity|rarity|currency|favours?|tribute|wombgifts?|logbooks?|emotions?|medallions?|chests?|items?|passive points)\b/i

/** Of two points as near, the one that gives more things goes first. */
export const worthIn =
  (english: Tree | undefined) =>
  (id: number): number =>
    english?.nodes[String(id)]?.effects.some(({ text }) => GIVES.test(text)) ? 1.5 : 1

/** The main tree, whole: the recommended opening, and then the nearest. Null when the Atlas has none
 *  of its names: it is of another game version, and there is nothing to recommend. */
export function recommendedPlan(
  english: AtlasPackage,
  language: AppLanguage,
  now: NowInTree = { placed: [], options: {} },
  about?: AboutPlayer
): AtlasPlan | null {
  const tree = mainTreeOf(english)
  const { missing: _missing, ...asked } = tree
    ? recommendedIn(tree, language, now.placed, about)
    : { missing: [], inOrder: [] }
  if (!tree || asked.inOrder.length === 0) {
    return null
  }
  const { after } = makeRoute(tree, { ...now, ...asked, wanted: [], rest: worthIn(tree) })
  return planOf(tree.id, own(MAIN_NAME[language]), after)
}

/** One mechanic, whole, by what the file says each point does. */
export function mechanicPlan(
  english: AtlasPackage,
  tree: string,
  name: string,
  now: NowInTree = { placed: [], options: {} }
): AtlasPlan | null {
  const found = english.trees.find(({ id }) => id === tree)
  return found
    ? planOf(tree, own(name), makeRoute(found, { ...now, wanted: [], rest: worthIn(found) }).after)
    : null
}

const planOf = (tree: string, name: AtlasText, steps: readonly AtlasStep[]): AtlasPlan | null =>
  steps.length > 0 ? { tree, name, origin: 'build', parts: [{ steps }] } : null
