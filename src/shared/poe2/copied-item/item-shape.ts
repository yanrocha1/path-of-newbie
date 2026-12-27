// Without imports: config/scripts/poe2/generate-item-language.mjs reads it with Node alone.

/** A number of an item: "+12", "13(6-16)" with the least and the most it could be, "-10(-20--5)", "5()". */
export const ROLL = String.raw`\d+(?:\.\d+)?(?:\((?:-?\d+(?:\.\d+)?(?:-{1,2}\d+(?:\.\d+)?)?)?\))?`
const NUMBER = new RegExp(String.raw`(?:(?<![\p{L}\d)%])[+-])?${ROLL}`, 'gu')
const HOLE = /([+-]?)\{(\d)(:\+)?\}/g

/** The sentence without its numbers, which is how a line finds its rule. */
export function shapeOfLine(line: string): {
  readonly shape: string
  readonly numbers: readonly string[]
} {
  const numbers: string[] = []
  const shape = line.replace(NUMBER, (number) => {
    numbers.push(number)
    return '#'
  })
  return { shape, numbers }
}

/** What a rule has where a line has a number: digits of its own, or a hole. `sign` is one the sentence
 *  itself writes before it, or "any" when the game writes the number's own. */
export type ItemPlace = string | { readonly hole: number; readonly sign: '' | '+' | '-' | 'any' }

export function itemShape(rule: string): {
  readonly shape: string
  readonly places: readonly ItemPlace[]
} {
  const holes: ItemPlace[] = []
  const open = rule.replace(HOLE, (_, sign: '' | '+' | '-', hole: string, own?: string) => {
    holes.push({ hole: Number(hole), sign: own ? 'any' : sign })
    // Not a letter, a digit or a sign, so the words around it stay as they are.
    return '\u0000'
  })
  const places: ItemPlace[] = []
  const shape = open
    .split('\u0000')
    .map((words, at) => {
      const { shape: own, numbers } = shapeOfLine(words)
      if (at > 0) {
        places.push(holes[at - 1]!)
      }
      places.push(...numbers)
      return own
    })
    .join('#')
  return { shape, places }
}
