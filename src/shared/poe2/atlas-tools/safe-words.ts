import type { AtlasPackage, AtlasText } from '../atlas/atlas-types'

// What the AI wrote for a card, read while spoilers are off. Its words show only when none of them can
// be a name the Atlas hides; any doubt hides the whole sentence.

const wordsOf = (text: string): readonly string[] => text.match(/[\p{L}\p{M}]+/gu) ?? []
const plain = (word: string): string => word.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/** Words that begin a sentence or go in a name of a route, beyond those the Atlas itself shows. */
const COMMON = new Set(
  `rota route farm farmar caminho path plano plan de do da dos das para pra por com sem e ou a o as os um uma
  the of for and to with in on it this that by from at mais menos mapa mapas map maps atlas principal main
  mecanica mechanic mecanicas inicio comeco start early cedo seguro segura safe calmo calma calm rapido rapida
  fast barato barata cheap moeda moedas currency itens item loot experiencia experience boss chefe chefes
  meu minha my aumenta da dao traz abre deixa ajuda faz gera melhora solta rende vale combina custa aproveita
  permite garante evita mantem reduz primeiro primeira first logo aqui here opens gives adds makes helps more
  brings lets keeps cheapest strong forte bom boa good better best cada each todo toda todos todas monstros
  monsters voce you sua seu your build personagem character escolha choose pega take perto near`
    .split(/\s+/)
    .map(plain)
)

export type SafeWords = (text: string) => boolean

export function safeWords(atlases: readonly AtlasPackage[]): SafeWords {
  const shown = new Set(COMMON)
  const hidden = new Set<string>()
  const read = (text: AtlasText): void =>
    wordsOf(text.safe ? text.text : (text.neutral ?? '')).forEach((word) => shown.add(plain(word)))
  const readHidden = ({ text, safe }: AtlasText): void => {
    if (!safe) {
      wordsOf(text).forEach((word) => /^\p{Lu}/u.test(word) && hidden.add(plain(word)))
    }
  }
  for (const each of [read, readHidden]) {
    for (const { trees } of atlases) {
      for (const tree of trees) {
        each(tree.name)
        for (const { name, effects, options } of Object.values(tree.nodes)) {
          ;[name, ...effects, ...options.flatMap((one) => [one.name, ...one.effects])].forEach(each)
        }
      }
    }
  }
  return (text) =>
    wordsOf(text).every((word) => {
      const one = plain(word)
      return shown.has(one) || (!hidden.has(one) && !/^\p{Lu}/u.test(word))
    })
}
