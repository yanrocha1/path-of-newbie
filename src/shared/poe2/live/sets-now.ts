import type { Poe2Build } from '../build/build-types'
import { phasesOf } from '../build/phases'
import type { WeaponSet } from './said-rooms'
import type { TreeChange } from './set-change'
import { fallsWith } from './set-order'
import { changeOf, type SetPath } from './set-path'
import {
  asHeld,
  keyOf,
  MOST_SLOTS,
  slotsOf,
  standing,
  toPut,
  unitsOf,
  WEAPON_SETS,
  without,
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
  /** How many have to come out of it for the rest to fit: only when the person's number, or all the
   *  points of the log together, say so. */
  readonly toFree: number
  /** It only seems to need that: their number in the game has to be asked first. */
  /** By what is only supposed something has to come out: never to be told as so. */
  readonly isGuess: boolean
  readonly isToCheck: boolean
  /** What to give back for that, in an order that never leaves a point loose. */
  readonly back: readonly PointIn[]
  /** How many points of `back` this stage puts again later, in some set. */
  readonly returning: number
  /** Of `toFree`, those the app cannot tell which are: some of `back` may be them. */
  readonly unnamed: number
  /** How many more the game has in it than the app supposed, or fewer when below zero. Null while the
   *  person's number or the places are not both known. */
  readonly off: number | null
}

export type SetsNow = {
  readonly sets: readonly [SetNow, SetNow]
  /** What can be put in each set right away, without giving back nor spending a new point. */
  readonly paid: readonly [one: number, two: number]
  /** The whole change to this stage, whichever set each point is of. Null too while what the app supposes
   *  leaves some point loose: no order of it can be trusted. */
  readonly change: TreeChange | null
  /** The places were read in the game's log, and not in the table of the campaign. */
  readonly isRead: boolean
  /** Where the app supposes the points, some hang from nothing. */
  readonly isLoose: boolean
  /** The app lost the count: only the two numbers of the game bring it back. */
  readonly isLost: boolean
}

/** Of these, in this order, the first ones that make room for so many in the set, with what hangs from
 *  them. One that goes in again later makes none. */
function backFor(
  { ground, placed }: SetPath,
  { turns, again }: Pick<TreeChange, 'turns' | 'again'>,
  set: WeaponSet,
  room: number
): { readonly back: readonly PointIn[]; readonly freed: number } {
  // Past the first turn something has to be put before: by then the app counts anew.
  const order = turns[0]?.back ?? []
  const isAgain = new Set(again.map(keyOf))
  const own = order.filter((one) => one.set === set && !isAgain.has(keyOf(one))).slice(0, room)
  const gone = new Set(own.map(keyOf))
  let now = placed
  for (const one of own) {
    fallsWith(ground, now, one).forEach((other) => gone.add(keyOf(other)))
    now = without(now, one)
  }
  return { back: order.filter((one) => gone.has(keyOf(one))), freed: own.length }
}

/** How each set of weapons is, why one does not go on, and what to give back for it to. */
export function setsNow(
  path: SetPath,
  build: Poe2Build,
  who: { readonly level: number | null; readonly dropped?: readonly number[] }
): SetsNow {
  const { ground, placed, counts, rooms, steps, stage, places, isFull, isLost } = path
  const wanted = path.wanted[stage] ?? new Map()
  const from = phasesOf(build)[stage]?.level ?? null
  // Of a stage still to come nothing has to be given back yet.
  const isHere = from === null || who.level === null || from <= who.level
  const isLoose = standing(ground.tree, placed, ground.starts).loose.length > 0
  const change = isHere && !isLoose && !isLost ? changeOf(path, build, { ...who, stage }) : null
  const target = asHeld(ground, placed, wanted)
  const missing = toPut(placed, target)
  const targetUnits = unitsOf(target)
  const most = places ?? slotsOf(who.level, counts)
  const firstToPay = steps.findIndex((step) => step.points > 0 || step.stage !== stage)
  const paidSteps = isLost ? [] : firstToPay === -1 ? steps : steps.slice(0, firstToPay)
  const sets = WEAPON_SETS.map((set): SetNow => {
    const held = set === 1 ? counts.one : counts.two
    const said = rooms[set - 1] ?? null
    const room = said ?? (isFull ? { open: 0, most: 0 } : null)
    const asked = missing.filter((one) => one.set === set)
    const lacks = asked.length
    const of =
      places ?? Math.min(MOST_SLOTS, Math.max(most ?? held + lacks, held + (room?.open ?? 0)))
    const open = room?.open ?? Math.max(0, of - held)
    const has = of - open
    const staying = targetUnits.filter((one) => one.set === set).length - lacks
    // Where the campaign still has places to give, what does not fit only waits for them.
    const over = isHere && !isLost ? Math.max(0, Math.min(lacks - open, has - staying)) : 0
    const fresh = asked.filter(({ id }) => !placed.has(id)).length
    // One they have may be in this set already, so only those they lack prove anything.
    const isProved = room !== null && fresh > room.most
    const isGuess = over > 0 && !isProved && said?.isSure !== true
    const toFree = isProved ? over : 0
    const { back: named, freed } = backFor(path, change ?? { turns: [], again: [] }, set, toFree)
    const unnamed = toFree - freed
    const back = unnamed > 0 ? (change?.turns[0]?.back ?? []) : named
    return {
      set,
      has,
      of,
      open,
      said: said && (said.isSure ? 'sure' : 'unsure'),
      missing: lacks,
      toFree,
      isGuess,
      // Where all the new ones fit there is something to do before any of that.
      isToCheck: isGuess && fresh > open,
      back,
      returning: new Set(back.map(({ id }) => id).filter((id) => wanted.has(id))).size,
      unnamed,
      off: said && places !== null ? has - held : null
    }
  }) as [SetNow, SetNow]
  const paidIn = (set: WeaponSet): number =>
    paidSteps.flatMap((step) => step.put).filter((one) => one.set === set).length
  return { sets, paid: [paidIn(1), paidIn(2)], change, isRead: places !== null, isLoose, isLost }
}
