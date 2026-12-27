import type { AtlasPackage, AtlasPlan, AtlasStep, AtlasText } from '../atlas/atlas-types'
import { makeRoute, type WantedPoint } from './route-maker'
import { RECOMMENDED_MAIN } from './recommended-order'

// The routes the app makes by itself, with no AI: the order for the main tree and one whole mechanic.

export type AppLanguage = 'pt' | 'en'

const own = (text: string): AtlasText => ({ text, safe: true })

const CHOOSE: Record<AppLanguage, (what: string) => string> = {
  pt: (what) => `No jogo, escolha ${what}.`,
  en: (what) => `In the game, choose ${what}.`
}
export const MAIN_NAME: Record<AppLanguage, string> = {
  pt: 'Ordem recomendada',
  en: 'Recommended order'
}

export const mechanicName = (language: AppLanguage, tree: string): string =>
  language === 'pt' ? `Rota de ${tree}` : `${tree} route`

type SaidIn = Record<AppLanguage, string>
const CHOICES: readonly SaidIn[] = RECOMMENDED_MAIN.flatMap(({ choose }) =>
  choose ? [{ pt: CHOOSE.pt(choose.pt), en: CHOOSE.en(choose.en) }] : []
)

/** A route is kept with its words in the language of that day: those the app itself wrote are said in
 *  the one it is in now, and all others stay. `trees`: each mechanic's name now, and all it may have. */
export function appWordsIn(
  language: AppLanguage,
  trees: readonly { readonly now: string; readonly names: readonly string[] }[]
): (text: AtlasText) => AtlasText {
  const said = new Map<string, string>()
  for (const own of [MAIN_NAME, ...CHOICES]) {
    said.set(own.pt, own[language]).set(own.en, own[language])
  }
  for (const { now, names } of trees) {
    for (const name of names) {
      const own = mechanicName(language, now)
      said.set(mechanicName('pt', name), own).set(mechanicName('en', name), own)
    }
  }
  return (text) => {
    const own = said.get(text.text)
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

/** The names of the recommended order this Atlas has, and the ones it does not. `english`: the same
 *  Atlas in the language of that list. */
export function recommendedIn(
  english: Tree,
  language: AppLanguage
): { readonly points: readonly WantedPoint[]; readonly missing: readonly string[] } {
  const byName = new Map(Object.values(english.nodes).map(({ id, name }) => [name.text, id]))
  const points: WantedPoint[] = []
  const missing: string[] = []
  for (const { name, choose } of RECOMMENDED_MAIN) {
    const point = byName.get(name)
    if (point === undefined) {
      missing.push(name)
    } else {
      points.push({ point, ...(choose ? { reason: own(CHOOSE[language](choose[language])) } : {}) })
    }
  }
  return { points, missing }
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
  now: NowInTree = { placed: [], options: {} }
): AtlasPlan | null {
  const tree = mainTreeOf(english)
  const { points } = tree ? recommendedIn(tree, language) : { points: [] }
  if (!tree || points.length === 0) {
    return null
  }
  const { after } = makeRoute(tree, { ...now, wanted: [], inOrder: points, rest: worthIn(tree) })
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
