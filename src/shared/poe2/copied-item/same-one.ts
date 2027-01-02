import { withoutEnding } from './item-alone'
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

/** The name of a rare is drawn for it alone: with other lines, it is the same one after a change. */
export function sameRare(one: string, other: string): boolean {
  const [head, another] = [headOfItem(one), headOfItem(other)]
  return (
    head.rarity === 'rare' &&
    another.rarity === 'rare' &&
    head.base !== null &&
    head.name === another.name &&
    head.base === another.base
  )
}
