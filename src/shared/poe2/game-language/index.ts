// Without imports: config/scripts/poe2/generate-game-language.mjs reads it with Node alone.
export type GameLanguage = 'en' | 'pt'

/** The least and the most a shown number may be, or null for any. */
export type ShownLimit = readonly [least: number | null, most: number | null] | null

/** The game's English sentence and its own translation, or one for each range of its numbers. */
export type LineRule = readonly [
  english: string,
  translated: string | readonly (readonly [limits: readonly ShownLimit[], translated: string])[]
]

/** A sentence with a name of the game in it, or with another whole sentence, where `{name}` is. */
export type PhraseRule = readonly [
  english: string,
  translated: string,
  inside: readonly NameKind[] | 'line'
]

export type NameKind = 'bases' | 'uniques' | 'gems' | 'points' | 'words'

/** Written by config/scripts/poe2/generate-game-language.mjs from the game's own files. */
export type GameTranslation = {
  /** The game's version the texts came from; null while they were never brought. */
  readonly version: string | null
  readonly names: Readonly<Record<NameKind, Readonly<Record<string, string>>>>
  /** What each gem says of itself, by its English name. */
  readonly abouts: Readonly<Record<string, string>>
  readonly lines: readonly LineRule[]
  readonly phrases: readonly PhraseRule[]
}

/** Texts of the game in the player's language. What has no official translation stays in English. */
export type GameWords = {
  readonly language: GameLanguage
  readonly name: (kind: NameKind, english: string) => string
  /** Some points share their English name and not the translated one. */
  readonly point: (id: number, english: string) => string
  readonly about: (gem: string, english: string) => string
  readonly line: (english: string) => string
  /** The lines of one piece. A sentence the game breaks in two is only found with both, and its
   *  translation may have another number of lines. */
  readonly lines: (english: readonly string[]) => readonly string[]
}

export const ENGLISH_WORDS: GameWords = {
  language: 'en',
  name: (_kind, english) => english,
  point: (_id, english) => english,
  about: (_gem, english) => english,
  line: (english) => english,
  lines: (english) => english
}

/** A number as the game writes it: "+12", "(5-8)", "1.5". Its sign goes with it. */
const NUMBER =
  /(?:(?<![\w)%])[+-])?(?:\(-?\d+(?:\.\d+)?-{1,2}\d+(?:\.\d+)?\)|\d+(?:,\d{3})*(?:\.\d+)?)/g
const HOLE = /([+-]?)\{(\d)\}/g

/** The sentence without its numbers, which is how a line of an item finds its rule. */
type LineShape = { readonly shape: string; readonly numbers: readonly string[] }

export function shapeOf(line: string): LineShape {
  const numbers: string[] = []
  const shape = line.replace(NUMBER, (number) => {
    numbers.push(number)
    return '#'
  })
  return { shape, numbers }
}

/** The same of a rule: each place holds the hole's number, or the digits the rule itself writes. */
export function shapeOfRule(rule: string): {
  readonly shape: string
  readonly places: readonly (number | string)[]
} {
  const holes: number[] = []
  // A sign before a hole is part of the number that will fill it.
  const open = rule.replace(HOLE, (_, _sign: string, hole: string) => {
    holes.push(Number(hole))
    return '\u0000'
  })
  const places: (number | string)[] = []
  const shape = open
    .split('\u0000')
    .map(shapeOf)
    .reduce((whole, { shape: words, numbers }, at) => {
      if (at > 0) {
        places.push(holes[at - 1]!)
      }
      places.push(...numbers)
      return `${whole}${at > 0 ? '#' : ''}${words}`
    }, '')
  return { shape, places }
}

/** A sign the translation writes itself stays: "20% less" is "-20%" in other languages. */
const signed = (sign: string, value: string): string =>
  /^[+-]/.test(value) ? value : `${sign}${value}`

const fillRule = (rule: string, values: readonly string[]): string =>
  rule.replace(HOLE, (_, sign: string, hole: string) => signed(sign, values[Number(hole)] ?? ''))

type Rule = {
  readonly places: readonly (number | string)[]
  readonly translated: LineRule[1]
}

/** Every value the shown number can have: one, or the ends of "(5-8)". */
function endsOf(number: string): readonly number[] {
  const [, sign, first, last] = /^([+-]?)\(?(-?[\d.,]+)(?:-(-?[\d.]+)\))?$/.exec(number) ?? []
  const by = sign === '-' ? -1 : 1
  return [first, last]
    .filter((end) => end !== undefined)
    .map((end) => by * Number(end.replaceAll(',', '')))
}

const isWithin = (number: string, limit: ShownLimit): boolean =>
  !limit ||
  endsOf(number).every((end) => end >= (limit[0] ?? -Infinity) && end <= (limit[1] ?? Infinity))

function translate({ places, translated }: Rule, numbers: readonly string[]): string | null {
  const values: string[] = []
  for (const [at, place] of places.entries()) {
    const number = numbers[at]!
    if (typeof place === 'string') {
      if (place !== number) {
        return null
      }
    } else if (values[place] !== undefined && values[place] !== number) {
      return null
    } else {
      values[place] = number
    }
  }
  const text =
    typeof translated === 'string'
      ? translated
      : translated.find(([limits]) =>
          values.every((value, hole) => isWithin(value, limits[hole] ?? null))
        )?.[1]
  return text === undefined ? null : fillRule(text, values)
}

type Phrase = {
  readonly pattern: RegExp
  /** What each group of the pattern is: a hole's number, or the name. */
  readonly groups: readonly string[]
  readonly translated: string
  readonly inside: PhraseRule[2]
}

const PLACE = /([+-]?)\{(\d|name)\}/g

function phraseOf([english, translated, inside]: PhraseRule): Phrase {
  const groups = [...english.matchAll(PLACE)].map(([, , place]) => place!)
  const pattern = english
    .split(/[+-]?\{(\d|name)\}/)
    // Every second part is what the place holds.
    .map((part, at) =>
      at % 2 === 0
        ? part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
        : part === 'name'
          ? '(.+)'
          : `(${NUMBER.source})`
    )
    .join('')
  return { pattern: new RegExp(`^${pattern}$`), groups, translated, inside }
}

/** The longest sentence of an item, in lines. */
const MOST_LINES = 5

function own(names: Readonly<Record<string, string>>, english: string): string | undefined {
  return Object.hasOwn(names, english) ? names[english] : undefined
}

/** Names in one language and sentences in another: `names` and `texts` are the same when equal. */
export function mixedWords(names: GameWords, texts: GameWords): GameWords {
  const { about, line, lines } = texts
  return names === texts ? names : { ...names, about, line, lines }
}

/** The names a sentence keeps in English when the person's game is in English. */
const NAMED: readonly NameKind[] = ['bases', 'uniques', 'gems', 'points']

/** `namesInside`: the language of the names within the sentences. */
export function gameWords(
  { names, abouts, lines, phrases }: GameTranslation,
  namesInside: GameLanguage = 'pt'
): GameWords {
  const byShape = new Map<string, Rule[]>()
  for (const [english, translated] of lines) {
    const { shape, places } = shapeOfRule(english)
    const same = byShape.get(shape)
    if (same) {
      same.push({ places, translated })
    } else {
      byShape.set(shape, [{ places, translated }])
    }
  }
  const ruled = (english: string): string | null => {
    const { shape, numbers } = shapeOf(english)
    for (const rule of byShape.get(shape) ?? []) {
      const said = translate(rule, numbers)
      if (said !== null) {
        return said
      }
    }
    return null
  }
  const composed = phrases.map(phraseOf)
  const phrased = (english: string): string | null => {
    for (const { pattern, groups, translated, inside } of composed) {
      const found = pattern.exec(english)?.slice(1)
      if (!found) {
        continue
      }
      const holds = Object.fromEntries(groups.map((place, at) => [place, found[at]!]))
      const name = holds.name ?? ''
      const said =
        inside === 'line'
          ? lineOf(name)
          : inside
              .map((kind) => {
                const translated = own(names[kind], name)
                return translated !== undefined && namesInside === 'en' && NAMED.includes(kind)
                  ? name
                  : translated
              })
              .find((one) => one !== undefined)
      if (said) {
        return translated.replace(PLACE, (_, sign: string, place: string) =>
          place === 'name' ? said : signed(sign, holds[place] ?? '')
        )
      }
    }
    return null
  }
  const known = new Map<string, string | null>()
  const lineOf = (english: string): string | null => {
    let said = known.get(english)
    if (said === undefined) {
      said = ruled(english) ?? phrased(english)
      known.set(english, said)
    }
    return said
  }
  return {
    language: 'pt',
    name: (kind, english) =>
      own(names[kind], english) ??
      // A damage of two skills has the names of both.
      (kind === 'gems'
        ? english
            .split(' + ')
            .map((one) => own(names.gems, one) ?? one)
            .join(' + ')
        : english),
    about: (gem, english) => own(abouts, gem) ?? english,
    point: (id, english) =>
      own(names.points, `${english}#${id}`) ?? own(names.points, english) ?? english,
    // Never half of a sentence: what is not all known stays in English.
    line: (english) => lineOf(english) ?? english,
    lines: (english) => {
      const said: string[] = []
      for (let at = 0; at < english.length;) {
        let count = Math.min(MOST_LINES, english.length - at)
        let found: string | null = null
        for (; count > 0 && found === null; count -= 1) {
          found = lineOf(english.slice(at, at + count).join('\n'))
        }
        said.push(...(found?.split('\n') ?? [english[at]!]))
        at += found === null ? 1 : count + 1
      }
      return said
    }
  }
}
