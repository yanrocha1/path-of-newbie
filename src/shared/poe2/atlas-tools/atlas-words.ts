import type { AtlasNode, AtlasTree } from '../atlas/atlas-types'

export const plainText = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/[\p{M}'’!?.,:;"]/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()

/** What players call each mechanic, in both languages. */
const CALLED: Readonly<Record<string, readonly string[]>> = {
  atlas: ['main', 'main tree', 'principal', 'arvore principal', 'atlas'],
  breach: ['breach', 'breaches', 'fenda', 'fendas'],
  delirium: ['delirium', 'delirio'],
  ritual: ['ritual', 'rituals', 'rituais'],
  expedition: ['expedition', 'expeditions', 'expedicao', 'expedicoes'],
  abyss: ['abyss', 'abysses', 'abismo', 'abismos'],
  incursion: ['incursion', 'incursao', 'temple', 'templo']
}

/** Names the app itself gave a tree before: a route kept with one shows with the name of now. */
const FORMER_NAMES: Readonly<Record<string, readonly string[]>> = {
  incursion: ['Incursion', 'Incursão']
}

const ofIcon = (
  all: Readonly<Record<string, readonly string[]>>,
  icon: string | undefined
): readonly string[] => (icon !== undefined && Object.hasOwn(all, icon) ? (all[icon] ?? []) : [])

/** In lower case and without accents. */
export const calledNames = (icon: string | undefined): readonly string[] => ofIcon(CALLED, icon)
export const formerNames = (icon: string | undefined): readonly string[] =>
  ofIcon(FORMER_NAMES, icon)

/** The same Atlas in both languages, tree by tree; the first is the player's. Hidden texts are empty. */
export type AtlasShown = {
  readonly mine: readonly AtlasTree[]
  readonly other: readonly AtlasTree[]
}

const twinOf = ({ other }: AtlasShown, id: string): AtlasTree | undefined =>
  other.find((tree) => tree.id === id)

/** By its number in the list, its name in either language or what players call it. */
export function treeNamed(shown: AtlasShown, said: string): AtlasTree | undefined {
  const words = plainText(said)
  return shown.mine.find(
    (tree, index) =>
      words !== '' &&
      (words === String(index + 1) ||
        words === tree.id ||
        words === plainText(tree.name) ||
        words === plainText(twinOf(shown, tree.id)?.name ?? '') ||
        calledNames(tree.icon).includes(words))
  )
}

export type FoundPoint = { readonly tree: AtlasTree; readonly node: AtlasNode }

const searchedIn = (shown: AtlasShown, tree: string | undefined): readonly AtlasTree[] =>
  tree === undefined ? shown.mine : shown.mine.filter(({ id }) => id === tree)

const namesOf = (shown: AtlasShown, { tree, node }: FoundPoint): readonly string[] =>
  [node.name, twinOf(shown, tree.id)?.nodes[String(node.id)]?.name ?? ''].filter(Boolean)

export function pointsNamed(shown: AtlasShown, said: string, tree?: string): readonly FoundPoint[] {
  const number = /^#?(\d+)$/.exec(said.trim())?.[1]
  const words = plainText(said)
  return searchedIn(shown, tree).flatMap((one) =>
    Object.values(one.nodes)
      .map((node) => ({ tree: one, node }))
      .filter(
        (found) =>
          found.node.point !== 'start' &&
          (number === undefined
            ? words !== '' && namesOf(shown, found).some((name) => plainText(name) === words)
            : found.node.id === Number(number))
      )
  )
}

/** Every text of a point, in both languages, for the search. */
export function textOf(shown: AtlasShown, { tree, node }: FoundPoint): string {
  const twin = twinOf(shown, tree.id)?.nodes[String(node.id)]
  return plainText(
    [node, twin]
      .flatMap((one) =>
        one
          ? [one.name, ...one.stats, ...one.options.flatMap(({ name, stats }) => [name, ...stats])]
          : []
      )
      .join('\n')
  )
}

function pairs(text: string): readonly string[] {
  const words = ` ${plainText(text)} `
  return Array.from({ length: words.length - 1 }, (_, at) => words.slice(at, at + 2))
}

const ALIKE = 0.4

/** The shown names most like this one, in the player's language and, when it is closer, the other. */
export function similarNames(
  shown: AtlasShown,
  said: string,
  tree?: string,
  most = 4
): readonly string[] {
  const own = pairs(said)
  const best = new Map<string, number>()
  for (const one of searchedIn(shown, tree)) {
    for (const node of Object.values(one.nodes)) {
      if (node.point === 'start') {
        continue
      }
      for (const name of namesOf(shown, { tree: one, node })) {
        const theirs = pairs(name)
        const shared = own.filter((pair) => theirs.includes(pair)).length
        const alike = (2 * shared) / (own.length + theirs.length)
        if (alike >= ALIKE) {
          best.set(name, Math.max(alike, best.get(name) ?? 0))
        }
      }
    }
  }
  return [...best]
    .toSorted((a, b) => b[1] - a[1])
    .slice(0, most)
    .map(([name]) => name)
}
