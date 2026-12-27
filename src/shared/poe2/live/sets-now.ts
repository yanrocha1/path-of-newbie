import type { Poe2Build } from '../build/build-types'
import { phasesOf } from '../build/phases'
import type { WeaponSet } from './said-rooms'
import type { TreeChange } from './set-change'
import { isSafe } from './set-order'
import { changeOf, type SetPath } from './set-path'
import {
  asHeld,
  MOST_SLOTS,
  slotsOf,
  toPut,
  WEAPON_SETS,
  without,
  type Placed,
  type PointIn
} from './weapon-sets'

/** One set of weapons of the person, in the stage they are in. */
export type SetNow = {
  readonly set: WeaponSet
  /** Points in it, and how many it can have by their level. */
  readonly has: number
  readonly of: number
  /** How many more it takes: the person's own number when they gave one. */
  readonly open: number
  readonly said: 'sure' | 'unsure' | null
  /** What this stage still asks for in it. */
  readonly missing: number
  /** What to give back for the rest to fit, in an order that never leaves a point loose. Empty while the
   *  set can go on. */
  readonly back: readonly PointIn[]
  /** The game has this many more in it than the app can tell, and they are in the way too: some of
   *  `back` may be them. */
  readonly unnamed: number
  /** How many more the game has in it than the app supposed, or fewer when below zero. Null while the
   *  person's number or the places are not both known. */
  readonly off: number | null
}

export type SetsNow = {
  readonly sets: readonly [SetNow, SetNow]
  /** What can be put in each set right away, without giving back nor spending a new point. */
  readonly paid: readonly [one: number, two: number]
  /** The whole change to this stage, whichever set each point is of. */
  readonly change: TreeChange | null
  /** The places were read in the game's log, and not in the table of the campaign. */
  readonly isRead: boolean
}

/** Of these, in this order, the first ones that make room for so many in the set. */
function backFor(
  { ground, placed }: SetPath,
  all: readonly PointIn[],
  set: WeaponSet,
  room: number
): readonly PointIn[] {
  if (room <= 0) {
    return []
  }
  const own = all.filter((one) => one.set === set).slice(0, room)
  let now: Placed = placed
  const isAlone = own.every((one) => {
    const safe = isSafe(ground, now, one)
    now = without(now, one)
    return safe
  })
  // Some hang from others that go too: up to the last one, all of them.
  return isAlone ? own : all.slice(0, all.lastIndexOf(own.at(-1)!) + 1)
}

/** How each set of weapons is, why one does not go on, and what to give back for it to. */
export function setsNow(
  path: SetPath,
  build: Poe2Build,
  who: { readonly level: number | null; readonly dropped?: readonly number[] }
): SetsNow {
  const { ground, placed, counts, rooms, steps, stage, places } = path
  const wanted = path.wanted[stage] ?? new Map()
  const from = phasesOf(build)[stage]?.level ?? null
  // Of a stage still to come nothing has to be given back yet.
  const isHere = from === null || who.level === null || from <= who.level
  const change = isHere ? changeOf(path, build, { ...who, stage }) : null
  const missing = [...toPut(placed, asHeld(ground, placed, wanted)), ...(change?.again ?? [])]
  // Past the first turn something has to be put before: by then the app counts anew.
  const order = change?.turns[0]?.back ?? []
  const most = places ?? slotsOf(who.level, counts)
  const firstToPay = steps.findIndex((step) => step.points > 0 || step.stage !== stage)
  const paidSteps = firstToPay === -1 ? steps : steps.slice(0, firstToPay)
  const sets = WEAPON_SETS.map((set): SetNow => {
    const held = set === 1 ? counts.one : counts.two
    const said = rooms[set - 1] ?? null
    const lacks = missing.filter((one) => one.set === set).length
    const of =
      places ?? Math.min(MOST_SLOTS, Math.max(most ?? held + lacks, held + (said?.open ?? 0)))
    const open = said?.open ?? Math.max(0, of - held)
    const back = backFor(path, order, set, lacks - open)
    const freed = back.filter((one) => one.set === set).length
    // Before the campaign gave them all, a small number is only one that is still to come.
    const isKnown = places !== null || of === MOST_SLOTS
    const extra = said && isKnown && isHere ? of - open - held : 0
    const unnamed = Math.max(0, Math.min(extra, lacks - open - freed))
    return {
      set,
      has: of - open,
      of,
      open,
      said: said && (said.isSure ? 'sure' : 'unsure'),
      missing: lacks,
      back: unnamed > 0 ? order : back,
      unnamed,
      off: said && places !== null ? of - open - held : null
    }
  }) as [SetNow, SetNow]
  const paidIn = (set: WeaponSet): number =>
    paidSteps.flatMap((step) => step.put).filter((one) => one.set === set).length
  return { sets, paid: [paidIn(1), paidIn(2)], change, isRead: places !== null }
}
