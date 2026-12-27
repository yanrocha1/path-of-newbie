import names from '../../../../shared/poe2/build/game-names.json'
import type { GameWords } from '../../../../shared/poe2/game-language'
import { placesFor } from '../../../../shared/poe2/live/own-pieces'
import { itemKind } from './item-look'

/** Bases whose name is also the everyday word for the piece. */
const EVERYDAY: ReadonlySet<string> = new Set(['Ring', 'Garment'])
/** With one of these in the sentence, the base may be the one to leave. */
const DOUBT: ReadonlySet<string> = new Set(
  `? not never avoid without except instead if unless maybe perhaps don't dont isn't isnt can't cant
  replace swap sell drop skip ditch until than upgrade nao nunca evite evitar sem exceto vez se talvez trocar troque venda ate pule melhor`.split(
    /\s+/
  )
)
/** Right beside the name, these say that others do as well. */
const OTHERS: ReadonlySet<string> = new Set(
  '/ or ou any qualquer like as tipo como similar'.split(' ')
)
/** Only before it: in Portuguese "no" is "in the". */
const NONE = 'no'
const SENTENCE = /(?<=[.!?;\n])/
const TOKEN = /[\p{L}\p{N}]+(?:'[\p{L}\p{N}]+)*|[/?]/gu

const tokensOf = (text: string): readonly string[] =>
  text.normalize('NFD').replace(/\p{M}/gu, '').replaceAll('’', "'").toLowerCase().match(TOKEN) ?? []

type Known = { readonly bases: Set<string>; isUnique: boolean }
type NameIndex = { readonly known: ReadonlyMap<string, Known>; readonly longest: number }

const indexes = new WeakMap<GameWords, NameIndex>()

/** The names in English, and in the language of the person's game. */
function indexOf(words: GameWords): NameIndex {
  const before = indexes.get(words)
  if (before) {
    return before
  }
  const known = new Map<string, Known>()
  let longest = 0
  const add = (name: string, base: string | null): void => {
    const tokens = tokensOf(name)
    const key = tokens.join(' ')
    const one = known.get(key) ?? { bases: new Set(), isUnique: false }
    if (base === null) {
      one.isUnique = true
    } else {
      one.bases.add(base)
    }
    known.set(key, one)
    longest = Math.max(longest, tokens.length)
  }
  for (const base of names.bases.filter((name) => !EVERYDAY.has(name))) {
    add(base, base)
    add(words.name('bases', base), base)
  }
  for (const unique of names.uniques) {
    add(unique, null)
    add(words.name('uniques', unique), null)
  }
  const index = { known, longest }
  indexes.set(words, index)
  return index
}

/** The one base for this place that the texts name, in English. Null when they name none or several, or
 *  leave a doubt: then nothing is shown as if the author had chosen it. */
export function baseInWords(
  texts: readonly string[],
  /** As in the file: "Weapon 1". */
  place: string,
  words: GameWords
): string | null {
  const { known, longest } = indexOf(words)
  const found = new Set<string>()
  for (const sentence of texts.flatMap((text) => text.split(SENTENCE))) {
    const tokens = tokensOf(sentence)
    const isUnsure = tokens.some((token) => DOUBT.has(token))
    let at = 0
    while (at < tokens.length) {
      let length = Math.min(longest, tokens.length - at)
      while (length > 0 && !known.has(tokens.slice(at, at + length).join(' '))) {
        length -= 1
      }
      const here = known.get(tokens.slice(at, at + length).join(' '))
      if (here?.isUnique) {
        return null
      }
      const fit = [...(here?.bases ?? [])].filter((base) =>
        placesFor(itemKind(base)).some((slot) => slot === place)
      )
      const [before = '', after = ''] = [tokens[at - 1], tokens[at + length]]
      if (
        fit.length > 0 &&
        (isUnsure || before === NONE || OTHERS.has(before) || OTHERS.has(after))
      ) {
        return null
      }
      fit.forEach((base) => found.add(base))
      at += Math.max(1, length)
    }
  }
  return found.size === 1 ? [...found][0]! : null
}
