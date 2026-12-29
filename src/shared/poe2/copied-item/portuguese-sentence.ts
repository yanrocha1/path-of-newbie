import { itemShape, ROLL, shapeOfLine, type ItemPlace } from './item-shape'
import { only, type Limit, type PortugueseItems, type Whereabouts } from './portuguese-data'

type Rule = {
  readonly places: readonly ItemPlace[]
  readonly english: string | null
  readonly limits: readonly (readonly Limit[])[]
  readonly where: Whereabouts | null
}

type Said = { readonly english: string | null; readonly where: Whereabouts | null }

/** The number and the sign that is its own, or null when the sentence cannot have it there. */
function valueAt(
  place: Exclude<ItemPlace, string>,
  number: string,
  isBare: boolean
): string | null {
  const sign = /^[+-]/.exec(number)?.[0] ?? ''
  const size = number.slice(sign.length)
  if (place.sign === 'any') {
    return sign || isBare ? number : null
  }
  if (place.sign) {
    return sign === place.sign ? size : null
  }
  return sign === '+' ? null : number
}

function isWithin(value: string, limit: Limit): boolean {
  const shown = Number.parseFloat(value)
  if (!limit) {
    return true
  }
  const [least, most] = limit
  return least === '!'
    ? shown !== most
    : shown >= (least ?? -Infinity) && shown <= (most ?? Infinity)
}

const HOLE = /([+-]?)\{(\d)(:\+)?\}/g

/** `isBare` takes a number without the sign the game's files give it: the site writes "Area has 10% chance",
 *  and no tablet with it was seen copied. */
function sayIn(rule: Rule, numbers: readonly string[], isBare = false): Said | null {
  const values: string[] = []
  for (const [at, place] of rule.places.entries()) {
    const number = numbers[at]!
    if (typeof place === 'string') {
      if (place !== number) {
        return null
      }
      continue
    }
    const value = valueAt(place, number, isBare)
    if (value === null || (values[place.hole] ?? value) !== value) {
      return null
    }
    values[place.hole] = value
  }
  const fits = rule.limits.every((limits) =>
    limits.every((limit, hole) => values[hole] === undefined || isWithin(values[hole], limit))
  )
  if (!fits) {
    return null
  }
  let isWhole = true
  const english =
    rule.english?.replace(HOLE, (_, sign: string, hole: string, signed?: string) => {
      const value = values[Number(hole)]
      isWhole &&= value !== undefined && !(sign && /^[+-]/.test(value))
      return signed && value && !isBare && !/^[+-]/.test(value) ? `+${value}` : `${sign}${value}`
    }) ?? null
  return { english: isWhole ? english : null, where: rule.where }
}

type Phrase = {
  readonly pattern: RegExp
  /** What each group of the pattern is: a hole's number, or the name. */
  readonly groups: readonly string[]
  readonly english: string
  readonly inside: PortugueseItems['phrases'][number][2]
}

/** Its sign goes with the number. */
const PLACE = /[+-]?\{(\d|name)\}/g

function phraseOf([translated, english, inside]: PortugueseItems['phrases'][number]): Phrase {
  const pattern = translated
    .split(PLACE)
    // Every second part is what the place holds.
    .map((part, at) =>
      at % 2 === 0
        ? part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
        : part === 'name'
          ? '([^]+)'
          : `([+-]?${ROLL})`
    )
    .join('')
  return {
    pattern: new RegExp(`^${pattern}$`),
    groups: [...translated.matchAll(PLACE)].map(([, place]) => place!),
    english,
    inside
  }
}

export type Item = {
  readonly itemClass: string | null
  readonly unique: string | null
  readonly isUnique: boolean
}
export type Origin = 'rune' | 'enchant' | 'own'

/** Of two sentences, the one that this very item can have while the other cannot. */
function oneOf(said: readonly Said[], item: Item, origin: Origin): string | null {
  const first = said[0]
  const isSame = said.every(
    ({ english }) => english !== null && english.toLowerCase() === first?.english?.toLowerCase()
  )
  if (first && isSame) {
    return first.english
  }
  const isHere = ({ where }: Said): boolean =>
    where !== null &&
    (origin === 'rune'
      ? where.rune
      : item.isUnique && origin === 'own'
        ? item.unique !== null && where.uniques.includes(item.unique)
        : item.itemClass !== null && where.classes.includes(item.itemClass))
  const here = said.filter(isHere)
  // One whose number is not known has no place either, and could be the right one.
  return here.length === 1 && said.every(({ english }) => english !== null)
    ? here[0]!.english
    : null
}

/** One sentence of a mod in English, or null when the game's files leave a doubt of which it is. */
export function sentencesOf(
  data: PortugueseItems
): (line: string, item: Item, origin: Origin) => string | null {
  const phrases = data.phrases.map(phraseOf)
  const byShape = new Map<string, Rule[]>()
  const inEnglish = new Set<string>()
  for (const [translated, english, limits = [], where = null] of data.lines) {
    const { shape, places } = itemShape(translated)
    const rules = byShape.get(shape) ?? []
    rules.push({ places, english, limits, where })
    byShape.set(shape, rules)
    if (english !== null) {
      inEnglish.add(itemShape(english).shape)
    }
  }

  /** "Concede Habilidade: X nível 20", "Atribui X" and what holds another whole sentence. */
  function composed(line: string, item: Item, origin: Origin): string | null {
    for (const { pattern, groups, english, inside } of phrases) {
      const found = pattern.exec(line)?.slice(1)
      if (!found) {
        continue
      }
      const holds = Object.fromEntries(groups.map((place, at) => [place, found[at]!]))
      const name = holds.name!
      const said = inside === 'line' ? sentence(name, item, origin) : only(data[inside], name)
      if (said) {
        return english.replace(PLACE, (_, place: string) =>
          place === 'name' ? said : holds[place]!
        )
      }
    }
    return null
  }

  function sentence(line: string, item: Item, origin: Origin): string | null {
    const { shape, numbers } = shapeOfLine(line)
    const rules = byShape.get(shape) ?? []
    const asWritten = rules.flatMap((rule) => sayIn(rule, numbers) ?? [])
    const said =
      asWritten.length > 0 ? asWritten : rules.flatMap((rule) => sayIn(rule, numbers, true) ?? [])
    return said.length > 0
      ? oneOf(said, item, origin)
      : (composed(line, item, origin) ??
          // Some the game itself leaves in English.
          (inEnglish.has(shape) ? line : null))
  }

  return sentence
}
