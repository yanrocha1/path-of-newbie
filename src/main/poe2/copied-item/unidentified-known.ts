import type { Poe2Build } from '../../../shared/poe2/build'
import { officialBase } from '../../../shared/poe2/build/game-names'
import { itemKind } from '../../../shared/poe2/build/item-kinds'
import type { CopiedHead, CopiedKnown } from '../../../shared/poe2/copied-item'

/** Only of weapons and of what goes in the other hand: every build wears one of each of the rest. */
const HANDS = ['Weapon 1', 'Weapon 2', 'Weapon 1 Swap', 'Weapon 2 Swap']
const NOT_HELD = ['ring', 'amulet', 'belt', 'body', 'helmet', 'gloves', 'boots', 'jewel', 'charm']
const NOT_COMPARED = ['lifeFlask', 'manaFlask', 'trap', 'fishingRod']

/** Whether any stage of the build holds that kind of weapon. Null for what is not held, and while the
 *  build does not say it. */
export function holdsKind(kind: string | null, build: Poe2Build | null): boolean | null {
  const isHeld = kind !== null && ![...NOT_HELD, ...NOT_COMPARED].includes(kind)
  const inHands = (build?.sets.items ?? []).flatMap(({ slots }) =>
    HANDS.flatMap((slot) => (slots[slot] ? [itemKind(slots[slot].base)] : []))
  )
  // A piece whose kind is not known could be of this one.
  return isHeld && inHands.length > 0 && !inHands.includes(null)
    ? inHands.some((one) => one === kind)
    : null
}

const numberIn = (text: string, line: RegExp): number | null => {
  const [, found] = line.exec(text) ?? []
  return found === undefined ? null : Number(found)
}

/** What the text of an item already tells before the game shows what it has. */
export function knownUnidentified(
  text: string,
  { name, base }: CopiedHead,
  build: Poe2Build | null,
  level: number | null
): CopiedKnown {
  const kind = itemKind(officialBase(base ?? name ?? '') ?? '')
  return {
    itemLevel: numberIn(text, /^\s*Item Level: (\d+)/m),
    asks: numberIn(text, /^\s*Requires: Level (\d+)/m),
    has: level,
    suits: holdsKind(kind, build)
  }
}
