import names from '../../../../../shared/poe2/build/game-names.json'
import { fold } from '../../../../../shared/poe2/documents/document-names'
import type { GameWords } from '../../../../../shared/poe2/game-language'
import type { TipSubject } from '../../game-tip/tip-view'

/** `name` is the game's own, in English; `shown`, the one of the person's game. */
export type KnownName = {
  readonly kind: 'gem' | 'base' | 'unique'
  readonly name: string
  readonly shown: string
}

const LISTS = [
  ['gem', 'gems', names.gems],
  ['unique', 'uniques', names.uniques],
  ['base', 'bases', names.bases]
] as const
const indexes = new WeakMap<GameWords, ReadonlyMap<string, KnownName>>()

/** By the whole name, in English or in the language of the person's game. */
function indexOf(words: GameWords): ReadonlyMap<string, KnownName> {
  const before = indexes.get(words)
  if (before) {
    return before
  }
  const index = new Map<string, KnownName>()
  for (const [kind, list, all] of LISTS) {
    for (const name of all) {
      const known = { kind, name, shown: words.name(list, name) }
      for (const key of [fold(name), fold(known.shown)]) {
        if (key !== '' && !index.has(key)) {
          index.set(key, known)
        }
      }
    }
  }
  indexes.set(words, index)
  return index
}

/** What the app knows by this name, or null: then it stays a common word, without a drawing. */
export const knownName = (written: string, words: GameWords): KnownName | null =>
  indexOf(words).get(fold(written)) ?? null

export function tipOf({ kind, name, shown }: KnownName, type: string): TipSubject {
  if (kind === 'gem') {
    return { kind: 'gem', name, level: null }
  }
  if (kind === 'unique') {
    return { kind: 'words', title: shown, type, lines: [] }
  }
  return {
    kind: 'item',
    item: {
      id: name,
      name,
      base: name,
      rarity: 'NORMAL',
      itemLevel: null,
      levelReq: null,
      quality: null,
      corrupted: false,
      enchantLines: [],
      runeLines: [],
      implicitLines: [],
      explicitLines: [],
      lines: []
    }
  }
}
