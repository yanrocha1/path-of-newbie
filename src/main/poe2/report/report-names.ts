import { literally } from './report-paths'

const ACCENTS: Readonly<Record<string, string>> = {
  a: 'aàáâãäå',
  c: 'cç',
  e: 'eèéêë',
  i: 'iìíîï',
  n: 'nñ',
  o: 'oòóôõöø',
  u: 'uùúûü',
  y: 'yýÿ'
}
/** Factory computer names and user names that are ordinary words: cutting them would eat the report. */
const ORDINARY = new Set(
  'account admin administrador administrator air all app arvore asus acer atlas build casa companion computador computer das default dell desktop dos erro error exile exilio game gamer games guest home imac jogo jogos lan lenovo local localhost loja mac macbook mapa mini notebook owner path pc player poe positivo pro root samsung sistema system tela teste test the tree user users usuario vaio van von win windows work workgroup'.split(
    ' '
  )
)

function withoutAccents(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '')
}

function isOrdinary(name: string): boolean {
  return ORDINARY.has(withoutAccents(name).toLowerCase())
}

function anyAccent(letter: string): string {
  const variants = ACCENTS[withoutAccents(letter).toLowerCase()]
  return variants ? `[${variants}]` : literally(letter)
}

/** `joaosilva` is also João Silva, joao.silva and João_Silva. */
function written(name: string): string {
  const letters = [...name].map(anyAccent)
  return /^\p{L}{6,}$/u.test(name) ? letters.join(String.raw`[\s._-]?`) : letters.join('')
}

export type NameCutter = (text: string) => string

/** Some five hundred names: more than that in one search stops the app or is refused. */
const MOST_LETTERS = 6_000
const WORDS = /[\p{L}\p{N}_](?:['’]?[\p{L}\p{N}_])*/gu
/** A capital, or letters with a number or a `_` among them. */
const LIKE_A_NAME = /^(?=.*\p{L})(?=.*[\p{Lu}\p{N}_])..+$/u

/** Too many names to search one by one: goes every word that is one of them or looks like one. */
function createGeneralCutter(names: ReadonlySet<string>, cut: string): NameCutter {
  const known = new Set([...names].map((name) => withoutAccents(name).toLowerCase()))
  return (text) =>
    text.replace(WORDS, (word) =>
      !isOrdinary(word) && (LIKE_A_NAME.test(word) || known.has(withoutAccents(word).toLowerCase()))
        ? cut
        : word
    )
}

/** Cuts these names alone, with a number after them or glued to another name. */
export function createNameCutter(names: readonly string[], cut: string): NameCutter {
  const found = new Set<string>()
  for (const name of names.map((entry) => entry.normalize('NFC').trim())) {
    // Each part of a full name says who it is as well as the whole.
    const parts = name.split(/[\s._@\\/-]+/).filter((part) => part.length >= 3)
    for (const entry of [name, ...parts].flatMap((part) => [part, part.replace(/\d+$/, '')])) {
      if (entry.length >= (entry === name ? 2 : 3) && !isOrdinary(entry)) {
        found.add(entry)
      }
    }
  }
  if (found.size === 0) {
    return (text) => text
  }
  if ([...found].reduce((letters, name) => letters + name.length, 0) > MOST_LETTERS) {
    return createGeneralCutter(found, cut)
  }
  const longestFirst = [...found].sort((a, b) => b.length - a.length).map(written)
  const matcher = new RegExp(
    String.raw`(?<![\p{L}\p{N}])(?:${longestFirst.join('|')})([\p{L}\p{N}]*(?:[-_#][\p{Lu}\p{N}][\p{L}\p{N}]*)*)`,
    'giu'
  )
  return (text) =>
    text.replace(matcher, (whole: string, rest: string) =>
      // Lower case goes on into another word: Ana is not in "analisar".
      /^\p{Ll}/u.test(rest) ? whole : cut
    )
}
