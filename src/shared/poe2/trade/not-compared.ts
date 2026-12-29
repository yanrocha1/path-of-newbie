import type { CopiedKind } from '../copied-item/item-text'
import { grantedSkill, type BaseFacts } from './base-facts'
import type { ItemLines } from './copied-lines'
import { readLine } from './trade-stats'

/** What makes an item unlike the ones for sale, whatever its lines are. */
export const APART = ['fractured', 'corrupted', 'mirrored', 'sanctified', 'sockets'] as const
export type NotCompared =
  | { readonly is: (typeof APART)[number] }
  /** The search cannot ask for it, nor tell which of the others have it. */
  | { readonly is: 'line' | 'skill'; readonly text: string }

const ROLLED = /\([+-]?\d[^()]*\)/g
/** As the item shows it, without the range the game writes beside each number. */
export const withoutRange = (line: string): string => line.replace(ROLLED, '')

/** Of these every base may come with a skill: it is only odd in the others. */
const OFTEN_GRANT: ReadonlySet<CopiedKind | null> = new Set<CopiedKind>([
  'wand',
  'staff',
  'sceptre',
  'shield',
  'buckler',
  'focus',
  'spear',
  'quarterstaff',
  'talisman'
])
const RUNEMADE = /^Rune(?:mastered|forged) /

const byLine = (texts: readonly string[]): readonly NotCompared[] =>
  texts.map((text) => ({ is: 'line', text: withoutRange(text) }))

/** All of the item that no search asks for, so the ones found only say from how much up it is worth. */
export function notCompared(
  item: ItemLines,
  bases: BaseFacts,
  /** Places for runes more than usual, which some searches ask for. */
  sockets: { readonly has: boolean; readonly areAsked: boolean }
): readonly NotCompared[] {
  const fact = bases.get(item.base ?? '') ?? bases.get((item.base ?? '').replace(RUNEMADE, ''))
  const isUnique = item.rarity === 'Unique'
  const grants = item.grants.filter((line) =>
    isUnique
      ? false
      : fact
        ? !fact.grants.has(grantedSkill(line))
        : bases.size > 0 && !OFTEN_GRANT.has(item.kind)
  )
  const implicits =
    fact && !isUnique
      ? item.implicits.filter((line) => !fact.implicits.has(readLine(line).shape))
      : []
  return [
    // Waystones are sold corrupted all the time, and only those answer for one.
    ...(['fractured', 'corrupted', 'mirrored', 'sanctified'] as const).flatMap((is) =>
      item[is] && !(is === 'corrupted' && item.itemClass === 'Waystones') ? [{ is }] : []
    ),
    ...(sockets.has && !sockets.areAsked ? [{ is: 'sockets' } as const] : []),
    ...grants.map((line) => ({ is: 'skill', text: grantedSkill(line) }) as const),
    ...byLine([...item.enchants, ...implicits])
  ]
}
