import { itemAlone } from '../copied-item/item-text'
import { areCorrupted } from './copied-lines'
import type { ValueSearch } from './value-search'

const LIKE_A_NAME = /^\p{L}[\p{L}\d'’ :-]{1,60}$/u

/** The search for a cut gem: its level, its quality and its places for supports are all there is to it, and
 *  a support has only its name. Null for anything else; what comes in piles has its price in our own file. */
export function gemSearch(text: string): ValueSearch | null {
  const lines = itemAlone(text)
    .trim()
    .split(/\r?\n/)
    .map((line) => line.trim())
  const [itemClass, rarity, name = ''] = lines
  const after = (label: string): string =>
    lines.find((line) => line.startsWith(`${label}: `))?.slice(label.length + 2) ?? ''
  const level = Number.parseInt(after('Level'), 10)
  const isSupport = itemClass === 'Item Class: Support Gems'
  if (
    (itemClass !== 'Item Class: Skill Gems' && !isSupport) ||
    rarity !== 'Rarity: Gem' ||
    !LIKE_A_NAME.test(name) ||
    !(level > 0 || isSupport)
  ) {
    return null
  }
  const quality = Number.parseInt(after('Quality'), 10) || 0
  const sockets = after('Sockets').split(/\s+/).filter(Boolean).length
  return {
    byBase: false,
    blind: false,
    isOwn: false,
    query: {
      status: { option: 'securable' },
      type: name,
      stats: [],
      filters: {
        type_filters: { filters: { ...(quality > 0 && { quality: { min: quality } }) } },
        misc_filters: {
          filters: {
            ...(level > 0 && { gem_level: { min: level } }),
            ...(sockets > 0 && { gem_sockets: { min: sockets } }),
            corrupted: { option: String(areCorrupted(lines)) }
          }
        },
        trade_filters: { filters: { collapse: { option: 'true' } } }
      }
    }
  }
}
