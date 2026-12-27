/** Two lines are compared by what they are about: the endings, the small words and the verbs of liking
 *  say little of it. */
const SMALL = new Set(
  (
    'a o as os um uma uns umas de do da dos das em no na nos nas por pelo pela para pra pro com e ou que se ' +
    'eu voce vc ele ela me meu minha meus minhas seu sua seus suas isso isto esse essa este esta mais muito ' +
    'muita so ja quando como sempre bem ser sou estar esta estou tem ter tenho quer quero queria prefere ' +
    'prefiro preferir gosta gosto gostar usa uso usar joga jogo jogar jogador curte curto acha acho the a an of in on at ' +
    'to for with and or that this my your their i you they is are am be been do does have has want wants ' +
    'like likes prefer prefers use uses play plays player very more only just when always it its'
  ).split(' ')
)
const AGAINST = new Set(
  (
    'nao nunca sem jamais nem odeia odeio detesta detesto evita evito evitar parou parei ' +
    'not no never without dont doesnt hate hates avoid avoids dislike dislikes stopped cannot cant'
  ).split(' ')
)
const STEM_LETTERS = 5

export const plainWords = (text: string): readonly string[] =>
  text
    .normalize('NFD')
    .replace(/[\p{M}'’]/gu, '')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)

/** What a line is about. */
export function subjectOf(text: string): readonly string[] {
  const words = plainWords(text)
  const stems = words
    .filter((word) => !SMALL.has(word) && !AGAINST.has(word))
    .map((word) => word.replace(/s$/, '').slice(0, STEM_LETTERS))
  // "I like it" is about nothing the app can tell: its words are all there is.
  return [...new Set(stems.length > 0 ? stems : words)].toSorted()
}

const isAgainst = (text: string): boolean =>
  plainWords(text).filter((word) => AGAINST.has(word)).length % 2 === 1

/** Short and one way: enough to know the same line again, and not to read it. */
export function markOf(text: string): string {
  let hash = 0x811c9dc5
  for (const letter of text) {
    hash = Math.imul(hash ^ letter.codePointAt(0)!, 0x01000193)
  }
  return (hash >>> 0).toString(36).padStart(7, '0')
}

const SAME = 0.6

function likeness(one: readonly string[], other: readonly string[]): number {
  const shared = one.filter((stem) => other.includes(stem)).length
  return shared / (one.length + other.length - shared || 1)
}

/** `opposite`: about the same thing, and one of them says no. */
export function compareLines(one: string, other: string): 'same' | 'opposite' | 'other' {
  return likeness(subjectOf(one), subjectOf(other)) < SAME
    ? 'other'
    : isAgainst(one) === isAgainst(other)
      ? 'same'
      : 'opposite'
}

/** What is left of an erased line, so it does not come back by itself: what it was about, unreadable. */
export const erasedMark = (text: string): string =>
  [isAgainst(text) ? '-' : '+', ...subjectOf(text).map(markOf)].join('.')

export function isErased(marks: readonly string[], text: string): boolean {
  const [sign, ...own] = erasedMark(text).split('.')
  return marks.some((mark) => {
    const [theirs, ...stems] = mark.split('.')
    return theirs === sign && likeness(own, stems) >= SAME
  })
}
