import { withoutEnding, writtenMods } from './item-alone'
import { itemShape, shapeOfLine } from './item-shape'
import type { PortugueseItems } from './portuguese-data'

const HOLE = /[+-]?\{\d(?::\+)?\}/g
const words = (text: string): string => text.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`)

/** What an item of the game in English has that is in none of the game's own sentences: nobody knows
 *  what it does. The engine only tells that after measuring the item. */
export function unknownLines(
  data: Pick<PortugueseItems, 'lines' | 'phrases'>
): (text: string) => readonly string[] {
  const shapes = new Set<string>()
  for (const [, english] of data.lines) {
    for (const line of english?.split('\n') ?? []) {
      shapes.add(itemShape(line).shape)
    }
  }
  const phrases = data.phrases.map(([, english, inside]) => {
    const [before = '', after = ''] = english.split('{name}')
    const [from, to] = [before, after].map((part) => words(part.replaceAll(HOLE, '#')))
    return { says: new RegExp(`^${from}(.+)${to}$`), isLine: inside === 'line' }
  })
  const isKnown = (line: string): boolean => {
    const { shape } = shapeOfLine(line)
    return (
      shapes.has(shape) ||
      phrases.some(({ says, isLine }) => {
        const [, rest] = says.exec(shape) ?? []
        return rest !== undefined && (!isLine || isKnown(rest))
      })
    )
  }
  return (text) =>
    writtenMods(text)
      .map(withoutEnding)
      .filter((line) => !isKnown(line))
}
