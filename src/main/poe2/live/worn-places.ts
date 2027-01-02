import { headOfItem, itemAlone, sameItem, type CopiedKept } from '../../../shared/poe2/copied-item'
import {
  isOwnSlot,
  placesIn,
  type JewelSlot,
  type LastPut,
  type OwnPlace,
  type OwnSlot,
  type WeaponPass,
  type WornPiece
} from '../../../shared/poe2/live/own-pieces'
import { placeOfJewel, type JewelAsk } from '../../../shared/poe2/live/jewel-place'
import {
  handToMoveTo,
  otherPlace,
  placeToWear,
  type Held
} from '../../../shared/poe2/live/own-places'
import {
  changed,
  heldIn,
  isStillThere,
  lastOf,
  NO_PILE,
  saidNow,
  takenBack,
  timed,
  withoutPiece,
  wornWith,
  type Kept,
  type Pile,
  type Texts
} from './piece-piles'

export type WornWhere = Pick<
  Extract<CopiedKept, { is: 'kept' }>,
  'slot' | 'instead' | 'already' | 'equal'
>

/** The item the person said to be in another place, and where it is now. */
export type Righted = { readonly text: string; readonly where: WornWhere }

type Put = { readonly pile: Pile; readonly where: WornWhere }

/** The names of what is no longer worn anywhere. */
function cameOff(before: Texts, now: Texts): readonly string[] {
  const left = Object.values(now)
  return placesIn(before).flatMap((slot) => {
    const text = before[slot]!
    const at = left.indexOf(text)
    if (at !== -1) {
      left.splice(at, 1)
      return []
    }
    return [headOfItem(text).name ?? slot]
  })
}

/** Puts the item where it fits, and what makes room for it in the other hand. */
function fitted(from: Pile, text: string, slot: OwnSlot): Pile {
  const said = from.said ?? {}
  const { kind } = headOfItem(text)
  const other = handToMoveTo(slot, kind, heldIn(from), said)
  const makesRoom = from.now[slot]
  if (!other || makesRoom === undefined) {
    return saidNow(changed(from, wornWith(from.now, { [slot]: text })), [slot])
  }
  const next = changed(from, { ...from.now, [slot]: text, [other]: makesRoom })
  return saidNow({ ...next, said: { ...next.said, [other]: said[slot]! } }, [slot])
}

/** What was worn before the item of `from` came, and whether that is one undo away. */
function beforeIt(pile: Pile, from: OwnSlot): { was: Texts; isLast: boolean } {
  const text = pile.now[from]
  const [last] = pile.before
  const known = Object.values(last?.texts ?? {})
  const others = placesIn(pile.now).flatMap((slot) => (slot === from ? [] : pile.now[slot]!))
  if (last && !last.gave && !known.some((one) => one === text)) {
    if (others.every((one) => known.includes(one))) {
      return { was: last.texts, isLast: true }
    }
  }
  const was = withoutPiece(pile, from)
  const { [from]: back, ...rest } = was
  return { was: back !== undefined && others.includes(back) ? rest : was, isLast: false }
}

/** It was just put in `from`, and it is in `to`. What was in each place before comes back, but for a
 *  piece just said to be worn: that one is in another place. The same undo takes it all back. */
function righted(pile: Pile, from: OwnSlot, to: OwnSlot): Pile {
  const text = pile.now[from]
  if (text === undefined || from === to) {
    return pile
  }
  const { was, isLast } = beforeIt(pile, from)
  const base = timed({ now: was, before: [] }, pile, lastOf(pile))
  const said = base.said ?? {}
  const there = was[to]
  const other =
    there === undefined ? null : otherPlace(to, headOfItem(text).kind, heldIn(base), said)
  const now =
    other && there !== undefined
      ? { ...was, [to]: text, [other]: there }
      : wornWith(was, { [to]: text })
  const { before } = isLast ? pile : changed(pile, now)
  const next = timed({ now, before }, base)
  return saidNow(other ? { ...next, said: { ...next.said, [other]: said[to]! } } : next, [to])
}

/** The other places with the very same words, when there are any. */
function equalTo(texts: Texts, text: string, slot: OwnPlace): Pick<WornWhere, 'equal'> {
  const equal = placesIn(texts)
    .filter(isOwnSlot)
    .filter((one) => one !== slot && sameItem(texts[one]!, text))
  return equal.length > 0 ? { equal } : {}
}

/** The person says where each one is. `where`: of a single one, when another place has its equal. */
export function putOn(
  from: Pile,
  pieces: readonly WornPiece[]
): { readonly pile: Pile; readonly where: WornWhere | null } {
  const texts = Object.fromEntries(pieces.map(({ slot, text }) => [slot, itemAlone(text)]))
  const now = wornWith(from.now, texts)
  const slots = pieces.map(({ slot }) => slot)
  const [only] = pieces
  const other = only && pieces.length === 1 ? equalTo(now, only.text, only.slot) : {}
  return {
    pile: saidNow(changed(from, now), slots),
    where:
      only && other.equal
        ? { slot: only.slot, instead: cameOff(from.now, now), already: false, ...other }
        : null
  }
}

/** A jewel goes by itself to an empty socket among those the character has (`sockets`), unless only the
 *  person can say which, and then why. Null when they have none. */
export function putInSocket(
  from: Pile,
  text: string,
  sockets: readonly JewelSlot[],
  isAllRead: boolean
): Put | JewelAsk | null {
  const place = placeOfJewel({ text, isAllRead, sockets, textIn: (slot) => from.now[slot] })
  if (place.is === 'ask' || place.is === 'no-socket') {
    return place.is === 'ask' ? place.why : null
  }
  const { slot } = place
  return place.is === 'already'
    ? { pile: from, where: { slot, instead: [], already: true } }
    : { pile: putOn(from, [{ slot, text }]).pile, where: { slot, instead: [], already: false } }
}

/** Null for what goes nowhere. */
export function putWhereFits(
  from: Pile,
  text: string,
  compared: string | null,
  goal: Held
): Put | null {
  // Two of the very same words cannot be told apart: each of them is said to be worn. Whether this is
  // one more of them, only the person knows: the card offers the other place.
  const same = placesIn(from.now).filter((slot) => sameItem(from.now[slot]!, text))
  const [there] = same
  if (there) {
    return {
      pile: saidNow(from, same),
      where: {
        slot: there,
        instead: [],
        already: true,
        ...equalTo(from.now, text, there)
      }
    }
  }
  const slot = placeToWear(headOfItem(text).kind, heldIn(from), compared, goal, from.said)
  if (!slot) {
    return null
  }
  const pile = fitted(from, itemAlone(text), slot)
  return { pile, where: { slot, instead: cameOff(from.now, pile.now), already: false } }
}

/** Null when it is no longer where the person saw it. */
export function putRight(from: Pile, { slot, text }: WornPiece, to: OwnPlace): Put | null {
  const kept = from.now[slot]
  if (
    kept === undefined ||
    !sameItem(kept, text) ||
    slot === to ||
    !isOwnSlot(slot) ||
    !isOwnSlot(to)
  ) {
    return null
  }
  const pile = righted(from, slot, to)
  const before = pile.before[0]?.texts ?? from.now
  return { pile, where: { slot: to, instead: cameOff(before, pile.now), already: false } }
}

/** Null when one is no longer where the person saw it, or finds something in its place. */
export function passed(from: Pile, passes: readonly WeaponPass[]): Put | null {
  const rest: Record<string, string | undefined> = { ...from.now }
  for (const { slot, text } of passes) {
    const kept = rest[slot]
    if (kept === undefined || !sameItem(kept, text)) {
      return null
    }
    delete rest[slot]
  }
  for (const { slot, to } of passes) {
    if (rest[to] !== undefined) {
      return null
    }
    rest[to] = from.now[slot]!
  }
  const pile = saidNow(
    changed(from, rest),
    passes.map(({ to }) => to)
  )
  return { pile, where: { slot: passes[0]!.to, instead: [], already: false } }
}

/** Without the last change of this pile. `of`: only the change that left this there. */
export function undone(piles: Kept['piles'], id: string, of: LastPut | null): Kept['piles'] {
  const from = piles[id] ?? NO_PILE
  const [last, ...rest] = from.before
  if (!last || (of && !isStillThere(from, of))) {
    return piles
  }
  if (of && last.texts[of.slot] === from.now[of.slot]) {
    // Something else changed since: that stays, and only this place goes back.
    return of.text === null ? piles : { ...piles, [id]: changed(from, withoutPiece(from, of.slot)) }
  }
  const { texts, gave } = last
  const there = gave && (piles[gave.from] ?? NO_PILE)
  const back =
    gave && there && gave.isMoved
      ? takenBack(there, gave.texts, gave.left ?? {})
      : gave && there && { ...there, now: wornWith(gave.texts, there.now) }
  return {
    ...piles,
    ...(gave && back && { [gave.from]: timed(back, back, there, from) }),
    [id]: timed({ now: texts, before: rest }, from, lastOf(from))
  }
}
