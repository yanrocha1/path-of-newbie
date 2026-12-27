import { shapeOfLine } from './item-shape'
import { own, type PortugueseItems } from './portuguese-data'

/** What a mod of this name says, and the least and the most of each of its numbers. */
export type AffixMod = readonly [
  shape: string,
  ranges: readonly (readonly [least: number, most: number])[]
]

/** The name of a mod in English. Two with one translation are told apart by what the mod below says;
 *  the engine finds the mod by this name, so in doubt there is none. */
export function affixOf(
  data: PortugueseItems,
  said: string,
  below: readonly string[]
): string | null {
  const found = own(data.affixes, said)
  if (found === undefined || typeof found === 'string') {
    return found ?? null
  }
  const { shape, numbers } = shapeOfLine(below.join('\n'))
  const values = numbers.map((number) => Math.abs(Number.parseFloat(number)))
  const possible = found.filter((name) =>
    own(data.affixMods, name)?.some(
      ([other, ranges]) =>
        other === shape.toLowerCase() &&
        ranges.length === values.length &&
        ranges.every(([least, most], at) => values[at]! >= least && values[at]! <= most)
    )
  )
  return possible.length === 1 ? possible[0]! : null
}
