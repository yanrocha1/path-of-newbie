import { itemShape, shapeOfLine } from './item-shape'
import type { PortugueseItems } from './portuguese-data'
import { sentencesOf } from './portuguese-sentence'

const HOLE = /([+-]?)\{(\d)(?::\+)?\}/g
const NO_ITEM = { itemClass: null, unique: null, isUnique: false }

/** A line of an ad, which the site writes in English, as the game in Portuguese writes it. Null when the way back
 *  does not give the very same line. */
export function linesInPortuguese(data: PortugueseItems): (line: string) => string | null {
  const back = sentencesOf(data)
  const byShape = new Map<string, (readonly [english: string, translated: string])[]>()
  for (const [translated, english] of data.lines) {
    if (english !== null) {
      const { shape } = itemShape(english)
      byShape.set(shape, [...(byShape.get(shape) ?? []), [english, translated]])
    }
  }
  return (line) => {
    const { shape, numbers } = shapeOfLine(line)
    const said = (byShape.get(shape) ?? []).flatMap(([english, translated]) => {
      const values: string[] = []
      for (const [at, place] of itemShape(english).places.entries()) {
        if (typeof place !== 'string') {
          const number = numbers[at]!
          values[place.hole] =
            place.sign && place.sign !== 'any' ? number.replace(/^[+-]/, '') : number
        }
      }
      const own = translated.replace(
        HOLE,
        (_, sign: string, hole: string) => `${sign}${values[Number(hole)]}`
      )
      return back(own, NO_ITEM, 'own') === line ? [own] : []
    })
    return new Set(said).size === 1 ? said[0]! : null
  }
}
