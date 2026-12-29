import type { CopiedKind } from '../copied-item'
import {
  canHoldTogether,
  placesFor,
  placesIn,
  usualPlaces,
  type OwnPlace,
  type OwnSlot
} from './own-pieces'
import { onlySecond } from './second-weapons'

/** The kind of what the person said they wear in each place; null when its text does not say it. */
export type Held = Partial<Readonly<Record<OwnPlace, CopiedKind | null>>>

const HANDS: readonly (readonly [main: OwnSlot, other: OwnSlot])[] = [
  ['Weapon 1', 'Weapon 2'],
  ['Weapon 1 Swap', 'Weapon 2 Swap']
]
const BOTH_HANDS: readonly CopiedKind[] = [
  'staff',
  'quarterstaff',
  'bow',
  'crossbow',
  'talisman',
  'twoHandMace',
  'twoHandAxe',
  'twoHandSword'
]
const OFF_HAND: readonly CopiedKind[] = ['shield', 'buckler', 'focus']
/** One in each hand. */
const IN_PAIRS: readonly CopiedKind[] = ['mace', 'axe', 'sword', 'claw', 'dagger']

/** Of the person's pieces or of the build's: both name these kinds the same way. */
export const isBothHands = (kind: string | null | undefined): boolean =>
  BOTH_HANDS.some((one) => one === kind)

/** Whether people hold this beside that weapon, leaving out what only a rare passive allows. */
function goesBeside(other: CopiedKind, main: CopiedKind | null): boolean {
  if (main === null) {
    return true
  }
  if (isBothHands(main)) {
    return main === 'bow' && other === 'quiver'
  }
  return (
    OFF_HAND.includes(other) ||
    (other === 'sceptre' && main !== 'sceptre') ||
    (IN_PAIRS.includes(other) && IN_PAIRS.includes(main))
  )
}

function isFree(slot: OwnSlot, kind: CopiedKind, held: Held): boolean {
  if (held[slot] !== undefined) {
    return false
  }
  const pair = HANDS.find((hands) => hands.includes(slot))
  if (!pair) {
    return true
  }
  const [main, other] = pair
  if (slot === main) {
    const beside = held[other]
    return beside === undefined || beside === null || goesBeside(beside, kind)
  }
  const weapon = held[main]
  // A weapon goes in the main hand first.
  return weapon === undefined
    ? OFF_HAND.includes(kind) || kind === 'quiver'
    : goesBeside(kind, weapon)
}

/** Whether it stays beside what is in the main hand. */
const canHold = (slot: OwnSlot, kind: CopiedKind, held: Held): boolean =>
  slot !== 'Weapon 2' || canHoldTogether(held['Weapon 1'] ?? null, kind)

/** Where the item goes without taking anything off. */
export const freePlaces = (kind: CopiedKind | null, held: Held): readonly OwnSlot[] =>
  kind ? placesFor(kind).filter((slot) => isFree(slot, kind, held)) : []

/** When the person last said that they wear what is in each place. */
export type Said = Partial<Readonly<Record<OwnPlace, number>>>

/** The time by a clock nobody sets while the app is open: Windows putting its own right between one ring
 *  and the other would make the first one look old, or not said yet. */
export const steadyNow = (): number => performance.timeOrigin + performance.now()

/** What was said within this is of the clothes they wear now. */
const JUST_SAID_MS = 10 * 60_000

/** A clock put back leaves times ahead of it: far ahead, they say nothing. */
const timeIn = (said: Said, slot: OwnPlace, now: number): number => {
  const at = said[slot] ?? -Infinity
  return at - now > JUST_SAID_MS ? -Infinity : at
}

export const isJustSaid = (said: Said, slot: OwnSlot, now: number): boolean =>
  now - timeIn(said, slot, now) <= JUST_SAID_MS

/** Later than all that was said, also twice in the same instant. */
export const nextSaid = (said: Said, now: number): number =>
  Math.max(now, ...placesIn(said).map((slot) => timeIn(said, slot, now) + 1))

/** Whether the item could be in this place of a hand with the other hand as it is. */
const isLike = (slot: OwnSlot, kind: CopiedKind, held: Held): boolean =>
  slot !== 'Weapon 2' ||
  goesBeside(kind, held['Weapon 1'] ?? null) ||
  (held[slot] === kind && canHold(slot, kind, held))

/** With something just said to be worn among the places of the item: the one said the longest ago gives
 *  way. The game's text does not say which hand a ring is on, and copying all they wear has to end in
 *  all of it. */
function oldestPlace(
  places: readonly OwnSlot[],
  { said, now, compared }: { said: Said; now: number; compared: string | null }
): OwnSlot | null {
  if (!places.some((slot) => isJustSaid(said, slot, now))) {
    return null
  }
  const [oldest] = places.toSorted((a, b) => {
    const [first, second] = [timeIn(said, a, now), timeIn(said, b, now)]
    return first === second ? Number(b === compared) - Number(a === compared) : first - second
  })
  return oldest ?? null
}

const isOfSwap = (slot: OwnSlot): boolean => slot.endsWith('Swap')

/** Whether nobody would be surprised to find it in this empty place of a hand. */
function isHandToFill(slot: OwnSlot, kind: CopiedKind, held: Held, goal: Held): boolean {
  if (slot === 'Weapon 1' || goal[slot] === kind) {
    return true
  }
  // A weapon takes the place of the one in use; what goes beside one goes where that one is.
  const isBeside = OFF_HAND.includes(kind) || kind === 'quiver'
  return isBeside && (!isOfSwap(slot) || held['Weapon 1 Swap'] !== undefined)
}

/** Where to keep an item the person says they wear: an empty place, and with none of them, the one it
 *  was compared in. A weapon takes the place of the one in the first set, unless the build (`goal`) has
 *  one like it in another place that is empty. What was just said to be worn never gives way to it while
 *  something older can. Null for what is not kept. */
export function placeToWear(
  kind: CopiedKind | null,
  held: Held,
  compared: string | null,
  goal: Held = {},
  said: Said = {},
  now = steadyNow()
): OwnSlot | null {
  if (!kind) {
    return null
  }
  // What only the second set asks for never takes the first one's weapon off.
  const second = onlySecond(kind, goal)
  if (second.length > 0) {
    return second.find((slot) => held[slot] === undefined) ?? second[0]!
  }
  const places = usualPlaces(kind)
  const isHand = HANDS[0]!.some((slot) => places.includes(slot))
  const free = freePlaces(kind, held).find(
    (slot) => !isHand || isHandToFill(slot, kind, held, goal)
  )
  const alike = places.filter((slot) => isLike(slot, kind, held))
  return (
    free ??
    oldestPlace(alike, { said, now, compared }) ??
    places.find((slot) => slot === compared && canHold(slot, kind, held)) ??
    places[0] ??
    null
  )
}

/** The other hand, when what is in the place of the new item was just said to be worn and goes on in that
 *  one beside it: a dagger makes room for a shield. */
export function handToMoveTo(
  slot: OwnSlot,
  kind: CopiedKind | null,
  held: Held,
  said: Said,
  now = steadyNow()
): OwnSlot | null {
  const [main, off] = HANDS[0]!
  const there = held[slot]
  if (!kind || !there || (slot !== main && slot !== off)) {
    return null
  }
  const other = slot === main ? off : main
  const fits =
    placesFor(there).includes(other) &&
    (slot === main ? goesBeside(there, kind) : goesBeside(kind, there))
  const isOlder = timeIn(said, other, now) < timeIn(said, slot, now)
  return fits && isOlder && isJustSaid(said, slot, now) ? other : null
}

/** Where a piece just said to be worn is, when the new item turns out to be in its place: in another one
 *  like it, with nothing the person just spoke of. */
export function otherPlace(
  slot: OwnSlot,
  kind: CopiedKind | null,
  held: Held,
  said: Said,
  now = steadyNow()
): OwnSlot | null {
  if (!isJustSaid(said, slot, now)) {
    return null
  }
  const isHand = HANDS[0]!.includes(slot)
  const [oldest] = usualPlaces(kind)
    .filter((one) => one !== slot && !isJustSaid(said, one, now))
    .filter((one) => !isHand || handToMoveTo(slot, kind, held, said, now) === one)
    .toSorted((a, b) => timeIn(said, a, now) - timeIn(said, b, now))
  return oldest ?? null
}

/** The place of this item where the app does not know what the person wears. Null when it knows them
 *  all; `hands` when a weapon for both hands takes that place. */
export function placeUnknown(
  kind: CopiedKind | null,
  held: Held
): { readonly slot: OwnSlot; readonly why: 'unknown' | 'hands' } | null {
  if (!kind) {
    return null
  }
  const usual = usualPlaces(kind)
  if (placesFor(kind).some((slot) => held[slot] !== undefined)) {
    const slot = usual.find((one) => isFree(one, kind, held))
    return slot ? { slot, why: 'unknown' } : null
  }
  const [slot] = usual
  if (!slot) {
    return null
  }
  const isTaken = slot === 'Weapon 2' && isBothHands(held['Weapon 1']) && !isFree(slot, kind, held)
  return { slot, why: isTaken ? 'hands' : 'unknown' }
}
