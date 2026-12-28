import type { ItemKind } from '../../../../shared/poe2/build/item-kinds'
import { placesFor } from '../../../../shared/poe2/live/own-pieces'

/** As the authors write them, in English and Portuguese, without accents. The longer names come first:
 *  what one of them took is not read again. */
const KIND_WORDS: readonly (readonly [ItemKind, RegExp])[] = [
  ['quarterstaff', /\b(?:quarter ?sta(?:ff|ffs|ves)|bast(?:ao|oes))\b/g],
  ['twoHandMace', /\b(?:two|2)[- ]?hand(?:ed)? maces?\b|\bmacas? de duas maos\b|\bmarretas?\b/g],
  ['twoHandAxe', /\b(?:two|2)[- ]?hand(?:ed)? axes?\b|\bmachados? de duas maos\b/g],
  ['twoHandSword', /\b(?:two|2)[- ]?hand(?:ed)? swords?\b|\bespadas? de duas maos\b/g],
  ['crossbow', /\b(?:crossbows?|bestas?)\b/g],
  ['lifeFlask', /\b(?:life flasks?|frascos? de vida)\b/g],
  ['manaFlask', /\b(?:mana flasks?|frascos? de mana)\b/g],
  ['staff', /\b(?:sta(?:ff|ffs|ves)|cajados?)\b/g],
  ['bow', /\b(?:bows?|arcos?)\b/g],
  ['mace', /\b(?:maces?|macas?)\b/g],
  ['axe', /\b(?:axes?|machad(?:o|os|inha|inhas))\b/g],
  ['sword', /\b(?:swords?|espadas?)\b/g],
  ['wand', /\b(?:wands?|varinhas?)\b/g],
  ['sceptre', /\b(?:scept(?:re|res|er|ers)|cetros?)\b/g],
  ['spear', /\b(?:spears?|lancas?)\b/g],
  ['flail', /\b(?:flails?|mangua(?:l|is))\b/g],
  ['claw', /\b(?:claws?|garras?)\b/g],
  ['dagger', /\b(?:daggers?|adagas?)\b/g],
  ['talisman', /\b(?:talism(?:an|ans|a|as))\b/g],
  ['buckler', /\b(?:bucklers?|broque(?:l|is))\b/g],
  ['shield', /(?<!energy )\bshields?\b|\bescudos?\b(?! de energia)/g],
  ['focus', /\b(?:focus|foci|focos?)\b/g],
  ['quiver', /\b(?:quivers?|aljavas?)\b/g],
  ['helmet', /\b(?:helm(?:et|ets|s)?|elmos?|capacetes?)\b/g],
  ['body', /\b(?:body armou?rs?|chest(?: ?piece)?|peitora(?:l|is)|armaduras?)\b/g],
  ['gloves', /\b(?:gloves?|luvas?)\b/g],
  ['boots', /\b(?:boots?|botas?)\b/g],
  ['belt', /\b(?:belts?|cintos?)\b/g],
  ['amulet', /\b(?:amulets?|amuletos?)\b/g],
  ['ring', /\b(?:rings?|ane(?:l|is))\b/g],
  ['charm', /\b(?:charms?|patuas?)\b/g]
]
/** With one of these the kind may be the one to leave. */
const DOUBT =
  /[?]|\b(?:not|never|avoid|without|except|instead|unless|don'?t|than|until|replace|swap|nao|nunca|evite|sem|exceto|vez|ate|troque)\b/
const LONGEST_NAME = 32

const plain = (text: string): string =>
  text.normalize('NFD').replace(/\p{M}/gu, '').replaceAll('’', "'").toLowerCase()

/** The kinds a line names, of those that go in `place` ("Weapon 1"). */
function kindsNamed(line: string, place: string): readonly ItemKind[] {
  let left = plain(line)
  return DOUBT.test(left)
    ? []
    : KIND_WORDS.flatMap(([kind, words]) => {
        const before = left
        left = left.replace(words, ' ')
        return left !== before && placesFor(kind).some((slot) => slot === place) ? [kind] : []
      })
}

/** The kind of piece the author's words ask for in a place, null when they name none or several, and
 *  their own first line when it is short and names it: "Rare ring". */
export function kindInWords(
  texts: readonly string[],
  place: string
): { readonly kind: ItemKind | null; readonly name: string | null } {
  const lines = texts.flatMap((text) => text.split('\n')).map((line) => line.trim())
  const named = new Set(lines.flatMap((line) => kindsNamed(line, place)))
  const [first = ''] = lines
  const title = first.replace(/[\s:.,;-]+$/, '')
  const isName = title.length <= LONGEST_NAME && kindsNamed(first, place).length > 0
  return { kind: named.size === 1 ? [...named][0]! : null, name: isName ? title : null }
}
