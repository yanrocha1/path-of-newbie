import { headOfItem } from '../../../shared/poe2/copied-item'
import { sameOne } from '../../../shared/poe2/copied-item/same-one'
import {
  canHoldTogether,
  isJewelSlot,
  placesIn,
  type LastPut,
  type OwnPlace
} from '../../../shared/poe2/live/own-pieces'
import {
  changed,
  HANDS,
  isStillThere,
  jewelsLike,
  lastOf,
  NO_PILE,
  takenBack,
  timed,
  wornWith,
  type Kept,
  type Pile,
  type Texts
} from './piece-piles'

/** The names of what could not go back to its place, for another piece is there by now. Empty when that
 *  place had nothing. */
export type NotBack = readonly string[]

type Change = { readonly before: Pile['before'][number]; readonly after: Texts }

/** The last change that left this in that place. */
function changeThat({ now, before }: Pile, { slot, text }: LastPut): Change | null {
  const at = before.findIndex(({ texts }, one) => {
    const after = one === 0 ? now : before[one - 1]!.texts
    return texts[slot] !== after[slot] && isStillThere({ now: after, before: [] }, { slot, text })
  })
  return at === -1 ? null : { before: before[at]!, after: at === 0 ? now : before[at - 1]!.texts }
}

/** Something else changed since: that stays, and all that this change moved goes back to where it was. */
function onlyThat(from: Pile, { before, after }: Change): { pile: Pile; notBack: NotBack | null } {
  const { now } = from
  const { texts } = before
  const moved = placesIn({ ...texts, ...after }).filter((slot) => texts[slot] !== after[slot])
  const isTaken = (slot: OwnPlace): boolean => now[slot] !== undefined && now[slot] !== after[slot]
  const isBack = (slot: OwnPlace): boolean => now[slot] === texts[slot]
  const stuck = new Set(moved.filter((slot) => isTaken(slot) && !isBack(slot)))
  /** Its old place is taken, so it stays in the new one: a piece is never lost by going back. */
  const staysHere = (slot: OwnPlace): boolean =>
    after[slot] !== undefined && [...stuck].some((one) => texts[one] === after[slot])
  for (let more = moved.filter(staysHere); more.some((slot) => !stuck.has(slot));) {
    more.forEach((slot) => stuck.add(slot))
    more = moved.filter(staysHere)
  }
  const back = moved.filter((slot) => !stuck.has(slot) && !isBack(slot))
  const next: Partial<Record<OwnPlace, string>> = { ...now }
  back.forEach((slot) => delete next[slot])
  /** Since then the person put it somewhere else. */
  const isElsewhere = (text: string, slot: OwnPlace): boolean =>
    isJewelSlot(slot)
      ? jewelsLike(next, text).length > 0
      : placesIn(next).some((one) => one !== slot && isTaken(one) && sameOne(next[one]!, text))
  for (const slot of back) {
    const text = texts[slot]
    if (text !== undefined && !isElsewhere(text, slot)) {
      next[slot] = text
    }
  }
  for (const pair of HANDS) {
    const [main, other] = pair.map((slot) => {
      const text = next[slot]
      return text === undefined ? null : headOfItem(text).kind
    })
    const mine = back.find((slot) => pair.some((one) => one === slot) && next[slot] !== undefined)
    if (mine !== undefined && !canHoldTogether(main ?? null, other ?? null)) {
      // What came since is held with both hands, or needs the other one.
      delete next[mine]
      stuck.add(mine)
    }
  }
  const notBack = [...stuck].flatMap((slot) => {
    const text = texts[slot]
    return text === undefined ? [] : [headOfItem(text).name ?? slot]
  })
  const was = { now: texts, ...(before.said && { said: before.said }) }
  return {
    pile: back.length > 0 ? changed(from, next, undefined, { ...was, before: [] }) : from,
    notBack: stuck.size > 0 ? notBack : null
  }
}

/** Without the last change of this pile. `of`: only the change that left this there, and never another
 *  one that came after it. `notBack`: null when all of it went back. */
export function undone(
  piles: Kept['piles'],
  id: string,
  of: LastPut | null
): { readonly piles: Kept['piles']; readonly notBack: NotBack | null } {
  const from = piles[id] ?? NO_PILE
  const [last, ...rest] = from.before
  if (!last) {
    return { piles, notBack: null }
  }
  if (of && !(isStillThere(from, of) && last.texts[of.slot] !== from.now[of.slot])) {
    const change = changeThat(from, of)
    const only = change && onlyThat(from, change)
    return only
      ? { piles: only.pile === from ? piles : { ...piles, [id]: only.pile }, notBack: only.notBack }
      : { piles, notBack: null }
  }
  const { texts, gave } = last
  const there = gave && (piles[gave.from] ?? NO_PILE)
  const back =
    gave && there && gave.isMoved
      ? takenBack(there, gave.texts, gave.left ?? {})
      : gave && there && { ...there, now: wornWith(gave.texts, there.now) }
  return {
    piles: {
      ...piles,
      ...(gave && back && { [gave.from]: timed(back, back, there, from) }),
      [id]: timed({ now: texts, before: rest }, from, lastOf(from))
    },
    notBack: null
  }
}
