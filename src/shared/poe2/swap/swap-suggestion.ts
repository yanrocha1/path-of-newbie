import { ITEM_SLOTS, type ItemSlot } from '../highlight-targets'

/** What the AI may say of a swap: only names and places. The numbers come from the engine and the
 *  item's text from the person. */
export type SwapSuggestion =
  | {
      readonly kind: 'support'
      readonly skill: string
      readonly remove?: string
      readonly add?: string
    }
  | { readonly kind: 'point'; readonly add?: string; readonly remove?: readonly string[] }
  | { readonly kind: 'item'; readonly slot: ItemSlot }

export const SWAP_LIMITS = {
  block: 1200,
  name: 60,
  /** The biggest step the engine measured gives back 16; half as much again is room for others. */
  removedPoints: 24,
  itemText: 4096,
  id: 300
} as const

const FIELDS: Readonly<Record<SwapSuggestion['kind'], readonly string[]>> = {
  support: ['kind', 'skill', 'remove', 'add'],
  point: ['kind', 'add', 'remove'],
  item: ['kind', 'slot']
}

/** What the game's names are made of, as in "Spectre: Vaal Guard", "Unleash Hell!" and "...and I
 *  Shall Rage". A path, an address or code does not fit in it. */
const NAME = /^(?:\.{3})?\p{L}(?:[\p{L}\p{N}' ,!’-]|:(?= ))*(?:\.{3})?$/u

const isName = (value: unknown): value is string =>
  typeof value === 'string' && value.length <= SWAP_LIMITS.name && NAME.test(value)
const isAbsentOrName = (value: unknown): value is string | undefined =>
  value === undefined || isName(value)

/** Null for anything that is not exactly one of the three swaps. */
export function swapSuggestion(value: unknown): SwapSuggestion | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null
  }
  const written: Partial<Record<string, unknown>> = { ...value }
  const { kind, skill, add, remove, slot } = written
  if (
    (kind !== 'support' && kind !== 'point' && kind !== 'item') ||
    Object.keys(written).some((key) => !FIELDS[kind].includes(key))
  ) {
    return null
  }
  if (kind === 'item') {
    const place = ITEM_SLOTS.find((one) => one === slot)
    return place ? { kind, slot: place } : null
  }
  if (!isAbsentOrName(add)) {
    return null
  }
  if (kind === 'support') {
    return isName(skill) && isAbsentOrName(remove) && (add || remove)
      ? { kind, skill, ...(remove ? { remove } : {}), ...(add ? { add } : {}) }
      : null
  }
  const removed = remove === undefined ? [] : Array.isArray(remove) ? remove : [remove]
  return removed.length <= SWAP_LIMITS.removedPoints &&
    removed.every(isName) &&
    (add || removed.length > 0)
    ? {
        kind,
        ...(add ? { add } : {}),
        ...(removed.length > 0 ? { remove: [...new Set(removed)] } : {})
      }
    : null
}
