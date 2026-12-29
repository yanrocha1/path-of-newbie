const NOTHING_NEW = 0.5

/** The words that say something, without accents and by their beginning: "mapas" and "mapa" are one. */
const wordsIn = (text: string): readonly string[] =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word.length > 3 || /\d/.test(word))
    .map((word) => (/\d/.test(word) ? word : word.slice(0, 5)))

/** Whether an explanation only says again, in the same words, what the lines beside it say. */
export function saysTheSame(explanation: string, lines: readonly string[]): boolean {
  const said = new Set(lines.flatMap(wordsIn))
  const words = [...new Set(wordsIn(explanation))]
  return (
    words.length > 0 && words.filter((word) => said.has(word)).length / words.length >= NOTHING_NEW
  )
}
