import { withoutEnding, writtenMods } from './item-alone'
import { shapeOfLine } from './item-shape'
import { headOfItem, itemAlone } from './item-text'

/** What is not of the item: its price in the stash, and what the copy with the details tells of each line. */
const ASIDE = /^(?:Note|Nota):|^[{(]|^-{8}$/

const own = (text: string): string =>
  itemAlone(text)
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== '' && !ASIDE.test(line))
    .map(withoutEnding)
    .join('\n')

/** The very same item, whatever it is for sale for and however it was copied. */
export const sameOne = (one: string, other: string): boolean => own(one) === own(other)

/** Two rares of one base may have drawn the same name. */
export function sameRareName(one: string, other: string): boolean {
  const [head, another] = [headOfItem(one), headOfItem(other)]
  return (
    head.rarity === 'rare' &&
    another.rarity === 'rare' &&
    head.base !== null &&
    head.name === another.name &&
    head.base === another.base
  )
}

/** What each line gives, whatever its number: a change may roll it again. */
const given = (text: string): readonly string[] => [
  ...new Set(writtenMods(text).map((line) => shapeOfLine(withoutEnding(line)).shape))
]

/** The same rare after a change, which leaves most of its lines. Counted in the one with fewer: a new line
 *  makes it no other. */
export function sameRare(one: string, other: string): boolean {
  const [mine, theirs] = [given(one), given(other)]
  const both = mine.filter((line) => theirs.includes(line)).length
  return sameRareName(one, other) && both * 2 >= Math.min(mine.length, theirs.length)
}
