import { createHash } from 'node:crypto'
import { headOfItem, isItemText, isUnidentified, sameItem } from '../../../shared/poe2/copied-item'
import { sameOne, sameRare } from '../../../shared/poe2/copied-item/same-one'
import {
  canHoldTogether,
  isJewelSlot,
  isOwnSlot,
  placesFor,
  placesIn,
  type JewelSlot,
  type LastPut,
  type OwnPlace,
  type OwnSlot,
  type SeenPiece,
  type WornPiece
} from '../../../shared/poe2/live/own-pieces'
import { mayHaveMore } from '../../../shared/poe2/live/jewel-place'
import { nextSaid, steadyNow, type Held, type Said } from '../../../shared/poe2/live/own-places'

export const VERSION = 2
const MOST_UNDOS = 20
/** Kept without the app knowing for whom. */
export const NOBODY = ''

export type Texts = Partial<Record<OwnPlace, string>>
export type Pile = {
  readonly now: Texts
  /** Missing in what comes from before this was kept; an older version leaves it out. */
  readonly said?: Said
  /** Places the person said to be empty. */
  readonly bare?: readonly OwnSlot[]
  /** What was worn before each change, the last one first. */
  readonly before: readonly {
    readonly texts: Texts
    readonly said?: Said
    /** When it changed. Missing in what comes from before this was kept. */
    readonly at?: number
    /** The change brought these from another pile: taking it back leaves them there again. `isMoved`:
     *  from a character's, where they go back unless something newer is there. `left`: what that one
     *  was left with. */
    readonly gave?: {
      readonly from: string
      readonly texts: Texts
      readonly isMoved?: boolean
      readonly left?: Texts
    }
  }[]
}
/** By character. A first version had one pile for all of them. */
export type Kept = {
  readonly version: typeof VERSION
  readonly piles: Readonly<Record<string, Pile>>
}

export const NO_PILE: Pile = { now: {}, before: [] }
export const NOTHING: Kept = { version: VERSION, piles: {} }

const BY_BUILD = 'build:'

/** Stands for a character the game never told of: only the build the person says it is on is known. */
export const ownerOfBuild = (build: string): string => `${BY_BUILD}${build}`
export const isByBuild = (key: string): boolean => key.startsWith(BY_BUILD)
/** Those are nobody else's, so whose they are is never asked. */
export const isPileByBuild = (id: string): boolean => id.startsWith('build-')

/** The key says when the character took its first point, and what was read of the game is forgotten when
 *  the person turns that off: only this stays. */
export const pileOf = (key: string): string => {
  const id = createHash('sha256').update(`pieces/${key}`).digest('hex').slice(0, 16)
  return isByBuild(key) ? `build-${id}` : id
}

function readTexts(raw: unknown): Texts {
  const from = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  return Object.fromEntries(
    placesIn(from).flatMap((slot) => {
      const text = from[slot]
      return typeof text === 'string' && isItemText(text) ? [[slot, text]] : []
    })
  )
}

const isRecord = (raw: unknown): raw is Record<string, unknown> =>
  typeof raw === 'object' && raw !== null

function readSaid(raw: unknown): { said?: Said } {
  const from = isRecord(raw) ? raw : {}
  const times = placesIn(from).flatMap((slot) => {
    const at = from[slot]
    return typeof at === 'number' && Number.isFinite(at) ? [[slot, at]] : []
  })
  return times.length > 0 ? { said: Object.fromEntries(times) } : {}
}

function readPile(raw: unknown): Pile {
  const { now, said, bare, before }: Record<string, unknown> = isRecord(raw) ? raw : {}
  const texts = readTexts(now)
  const empty = (Array.isArray(bare) ? bare : []).filter(isOwnSlot)
  return {
    now: texts,
    ...readSaid(said),
    ...(empty.length > 0 && { bare: empty }),
    before: (Array.isArray(before) ? before : [])
      .filter(isRecord)
      .map(({ texts, said: of, at, gave }) => ({
        texts: readTexts(texts),
        ...readSaid(of),
        ...(typeof at === 'number' && { at }),
        ...(isRecord(gave) &&
          typeof gave.from === 'string' && {
            gave: {
              from: gave.from,
              texts: readTexts(gave.texts),
              ...(gave.isMoved === true && { isMoved: true, left: readTexts(gave.left) })
            }
          })
      }))
  }
}

/** Nothing of an older version is lost: whose its pieces are is asked. */
export function readKept(saved: unknown): Kept {
  if (!isRecord(saved)) {
    return NOTHING
  }
  if (saved.version === 1 && Array.isArray(saved.before)) {
    const before = saved.before.map((texts: unknown) => ({ texts }))
    return { version: VERSION, piles: { [NOBODY]: readPile({ now: saved.now, before }) } }
  }
  return saved.version === VERSION && isRecord(saved.piles)
    ? {
        version: VERSION,
        piles: Object.fromEntries(
          Object.entries(saved.piles).map(([id, pile]) => [id, readPile(pile)])
        )
      }
    : NOTHING
}

/** Only what the game's own item text says, and only in a place that takes such an item. */
export function isWornPiece(raw: unknown): raw is WornPiece {
  if (typeof raw !== 'object' || raw === null || Object.keys(raw).length !== 2) {
    return false
  }
  const { slot, text } = raw as Record<string, unknown>
  if (typeof text !== 'string' || !isItemText(text)) {
    return false
  }
  const { kind } = headOfItem(text)
  return isJewelSlot(slot)
    ? kind === 'jewel' && !isUnidentified(text)
    : placesFor(kind).some((place) => place === slot)
}

export const HANDS: readonly (readonly [OwnSlot, OwnSlot])[] = [
  ['Weapon 1', 'Weapon 2'],
  ['Weapon 1 Swap', 'Weapon 2 Swap']
]

/** Where that jewel is, also as it was before a change. */
export const jewelsLike = (texts: Texts, text: string): readonly JewelSlot[] =>
  placesIn(texts)
    .filter(isJewelSlot)
    .filter((slot) => sameOne(texts[slot]!, text) || sameRare(texts[slot]!, text))

/** A weapon for both hands takes the shield out of the other one, as in the game, and the shield it.
 *  A jewel said to be in one socket is no longer in the one it was in. */
export function wornWith(before: Texts, put: Texts): Texts {
  const after = { ...before, ...put }
  for (const slot of placesIn(put).filter(isJewelSlot)) {
    for (const other of mayHaveMore(put[slot]!) ? [] : jewelsLike(after, put[slot]!)) {
      if (other !== slot && put[other] === undefined) {
        delete after[other]
      }
    }
  }
  for (const [main, other] of HANDS) {
    const [mine, beside] = [after[main], after[other]].map((text) =>
      text === undefined ? null : headOfItem(text).kind
    )
    const isOneNew = (put[main] === undefined) !== (put[other] === undefined)
    if (isOneNew && !canHoldTogether(mine ?? null, beside ?? null)) {
      delete after[put[main] === undefined ? main : other]
    }
  }
  return after
}

export const countOf = ({ now }: Pile): number => Object.keys(now).length

/** What was said to be empty stays so until something is put there, or everything is forgotten.
 *  `from`: also of a pile whose pieces came along. */
export function bareKept(pile: Pile, ...from: readonly (Pile | undefined)[]): Pile {
  const { bare: said, ...rest } = pile
  const before = countOf(pile) > 0 ? from.flatMap((one) => one?.bare ?? []) : []
  const bare = [...new Set(said ?? before)].filter((slot) => pile.now[slot] === undefined)
  return bare.length > 0 ? { ...rest, bare } : rest
}

export const withBare = (was: Kept['piles'], now: Kept['piles']): Kept['piles'] =>
  now === was
    ? was
    : Object.fromEntries(
        Object.entries(now).map(([id, pile]) => [
          id,
          pile === was[id] ? pile : bareKept(pile, was[id])
        ])
      )

export const heldIn = ({ now }: Pile): Held =>
  Object.fromEntries(placesIn(now).map((slot) => [slot, headOfItem(now[slot]!).kind]))

export const seen = ({ now }: Pile): readonly SeenPiece<OwnPlace>[] =>
  placesIn(now).map((slot) => {
    const text = now[slot]!
    const { name, base, kind, rarity } = headOfItem(text)
    return { slot, name, base, kind, rarity, text }
  })

/** The pile with the times of the pieces that stay in their place in one of those they come from. */
export function timed(
  pile: Pile,
  ...from: readonly (Pick<Pile, 'now' | 'said'> | undefined)[]
): Pile {
  const times = placesIn(pile.now).flatMap((slot) => {
    const known = from.flatMap((one) => {
      const at = one?.said?.[slot]
      return at !== undefined && one?.now[slot] === pile.now[slot] ? [at] : []
    })
    return known.length > 0 ? [[slot, Math.max(...known)]] : []
  })
  const { said: _before, ...rest } = pile
  return times.length > 0 ? { ...rest, said: Object.fromEntries(times) } : rest
}

/** The person says that they wear what is in these places. */
export function saidNow(pile: Pile, slots: readonly OwnPlace[]): Pile {
  const at = nextSaid(pile.said ?? {}, steadyNow())
  const there = slots.filter((slot) => pile.now[slot] !== undefined)
  return { ...pile, said: { ...pile.said, ...Object.fromEntries(there.map((slot) => [slot, at])) } }
}

/** `giver`: the pile some of the pieces come from. */
export const changed = (
  from: Pile,
  now: Texts,
  gave?: Pile['before'][number]['gave'],
  giver?: Pile
): Pile =>
  timed(
    {
      now,
      before: [
        {
          texts: from.now,
          ...(from.said && { said: from.said }),
          at: Date.now(),
          ...(gave && { gave })
        },
        ...from.before
      ].slice(0, MOST_UNDOS)
    },
    from,
    giver
  )

/** What was there before the last change, as `timed` takes it. */
export const lastOf = ({ before: [last] }: Pile): Pick<Pile, 'now' | 'said'> | undefined =>
  last && { now: last.texts, ...(last.said && { said: last.said }) }

/** What was there before the changes made since then, and the places they left with another piece. */
export function changedSince(
  { now, before }: Pile,
  since: number
): { texts: Texts; slots: readonly OwnPlace[] } {
  const later = before.findIndex(({ at = 0 }) => at < since)
  const texts = before.slice(0, later === -1 ? undefined : later).at(-1)?.texts ?? now
  return {
    texts,
    slots: placesIn(now).filter((slot) => now[slot] !== texts[slot])
  }
}

export const only = (texts: Texts, slots: readonly OwnPlace[]): Texts =>
  Object.fromEntries(Object.entries(texts).filter(([slot]) => slots.some((one) => one === slot)))

/** The pieces passed on go back to whom they came from. What that character put on since then is newer
 *  and stays, as if they had never left. */
export function takenBack(there: Pile, texts: Texts, left: Texts): Pile {
  const places = placesIn({ ...there.now, ...left, ...texts })
  const isSame = places.every((slot) => there.now[slot] === left[slot])
  const [last, ...before] = there.before
  if (isSame && last) {
    return timed({ now: last.texts, before }, there, lastOf(there))
  }
  const back = places.filter((slot) => there.now[slot] === left[slot])
  return changed(there, wornWith(only(texts, back), there.now))
}

/** Nothing took the place of what was put there, or of what left it. */
export function isStillThere({ now }: Pile, { slot, text }: LastPut): boolean {
  const there = now[slot]
  return text === null || there === undefined
    ? text === null && there === undefined
    : sameItem(there, text)
}

/** Without the piece of this place: the one that was there before it comes back. */
export function withoutPiece({ now, before }: Pile, slot: OwnPlace): Texts {
  const { [slot]: text, ...rest } = now
  const last = before.find(({ texts }) => texts[slot] !== text)?.texts[slot]
  // Since then that jewel went to another socket.
  const isElsewhere =
    last !== undefined &&
    isJewelSlot(slot) &&
    !mayHaveMore(last) &&
    jewelsLike(rest, last).length > 0
  return last === undefined || isElsewhere ? rest : wornWith(rest, { [slot]: last })
}

/** One pile with the pieces of nobody yet: its own ones stay where both have something. */
export const joined = (its: Pile, loose: Pile, gave: Pile['before'][number]['gave']): Pile =>
  bareKept(changed(its, wornWith(loose.now, its.now), gave, loose), its, loose)

export function withoutPlaces(pile: Pile, slots: readonly OwnPlace[]): Pile {
  const rest = Object.entries(pile.now).filter(([slot]) => !slots.some((one) => one === slot))
  return rest.length === countOf(pile) ? pile : changed(pile, Object.fromEntries(rest))
}
