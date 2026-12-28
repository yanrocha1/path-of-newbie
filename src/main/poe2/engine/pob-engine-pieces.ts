import type { Poe2PiecePlace, Poe2PieceRefusal, Poe2ReadPiece } from '../../../shared/poe2/engine'
import type { AffixOption, FloorModel } from '../../../shared/poe2/upgrades'
import { amounts } from './pob-engine-plan-values'
import { asList, asRec, numbers, numOrNull } from './pob-engine-upgrade-values'

const REFUSALS: readonly Poe2PieceRefusal[] = [
  'not-recognised',
  'wrong-slot',
  'level',
  'other-weapon',
  'needs-main',
  'loses-skill',
  'changes-tree'
]

const texts = (raw: unknown): string[] => (Array.isArray(raw) ? raw.map(String) : [])

const refusalOf = (raw: unknown): Poe2PieceRefusal | null =>
  raw === undefined || raw === null ? null : (REFUSALS.find((one) => one === raw) ?? 'wrong-slot')

function limitOf(raw: unknown): Poe2ReadPiece['limit'] {
  const { name, most } = asRec(raw)
  const count = numOrNull(most)
  return typeof name === 'string' && count !== null ? { name, most: count } : null
}

/** One answer for each text asked, whatever the engine sent. */
export function normalizeReadPieces(raw: unknown, count: number): readonly Poe2ReadPiece[] {
  const pieces = asList(asRec(raw).pieces)
  return Array.from({ length: count }, (_, at) => {
    const piece = asRec(pieces[at])
    return {
      name: piece.recognised === true ? String(piece.name ?? '') : null,
      unread: texts(piece.unread),
      limit: limitOf(piece.limit),
      places: asList(piece.places).map((place): Poe2PiecePlace => ({
        slot: String(place.slot ?? ''),
        refused: refusalOf(place.refused),
        path: numbers(place.path),
        opens: numOrNull(place.opens),
        out: typeof place.out === 'string' ? place.out : null,
        ...(typeof place.outToo === 'string' && { outToo: place.outToo }),
        ...(place.emptyHand === true && { emptyHand: true }),
        outUnread: texts(place.outUnread),
        lostSkills: texts(place.lostSkills),
        newSkills: texts(place.newSkills),
        runes: texts(place.runes),
        anoint: typeof place.anoint === 'string' ? place.anoint : null
      }))
    }
  })
}

export type SlotAffixes = {
  readonly slot: string
  /** Null for an empty jewel socket. */
  readonly out: string | null
  readonly base: string
  /** Most prefixes, and most suffixes. */
  readonly most: number
  readonly outUnread: readonly string[]
  readonly lostSkills: readonly string[]
  /** This jewel socket is not in the tree yet. */
  readonly closed: boolean
  /** A jewel socket like most others, where a mod is worth the same as in any of them. */
  readonly plain: boolean
  /** The bare piece as text, ready for the lines of its mods. */
  readonly raw: string
  /** Every number of the build with the bare piece on. */
  readonly before: FloorModel['before']
  readonly affixes: readonly (AffixOption & {
    readonly lines: readonly string[]
    /** The plainer jewels that also take this mod. */
    readonly bases: readonly string[]
  })[]
}

export type ClosedSocket = { readonly slot: string; readonly path: readonly number[] }

export type PieceAffixes = Omit<FloorModel, 'before'> & {
  /** Every number of the build as it is. */
  readonly worn: FloorModel['before']
  readonly slots: readonly SlotAffixes[]
  /** Jewel sockets within reach, the closest one first. */
  readonly closed: readonly ClosedSocket[]
}

export function nextPieceAffix(part: unknown, cursor: number): number | null {
  const next = numOrNull(asRec(part).nextCursor)
  return next !== null && next > cursor ? next : null
}

/** The first part describes the pieces; all of them bring numbers, in the order of the places. */
export function joinPieceAffixes(parts: readonly unknown[]): PieceAffixes | null {
  const [first] = parts.map(asRec)
  if (!first) {
    return null
  }
  const measured = parts.flatMap((part) => {
    const { effects } = asRec(part)
    return Array.isArray(effects) ? effects.map((one) => (one ? amounts(one) : null)) : []
  })
  const numbersAt = (place: unknown): FloorModel['before'] | null =>
    measured[(numOrNull(place) ?? 0) - 1] ?? null
  return {
    floors: amounts(first.floors),
    minion: first.minion === true,
    worn: amounts(first.worn),
    closed: asList(first.closed).map(({ slot, path }) => ({
      slot: String(slot ?? ''),
      path: numbers(path)
    })),
    slots: asList(first.slots).flatMap((slot) => {
      const before = numbersAt(slot.bare)
      // Alike places share the numbers of the first one.
      const bare = numbersAt(slot.affixesBare) ?? before
      if (!before || !bare) {
        return []
      }
      return [
        {
          slot: String(slot.slot ?? ''),
          out: typeof slot.out === 'string' ? slot.out : null,
          base: String(slot.base ?? ''),
          most: numOrNull(slot.most) ?? 3,
          outUnread: texts(slot.outUnread),
          lostSkills: texts(slot.lostSkills),
          closed: slot.closed === true,
          plain: slot.plain === true,
          raw: String(slot.raw ?? ''),
          before,
          affixes: asList(slot.affixes).flatMap(({ affix, group, lines, bases, effect }) => {
            const after = numbersAt(effect)
            const one = after && affixOf(affix, group, lines, bare, after)
            return one ? [{ ...one, bases: texts(bases) }] : []
          })
        }
      ]
    })
  }
}

function affixOf(
  affix: unknown,
  group: unknown,
  lines: unknown,
  before: FloorModel['before'],
  after: FloorModel['before']
): Omit<SlotAffixes['affixes'][number], 'bases'> {
  const names = new Set([...Object.keys(before), ...Object.keys(after)])
  const delta = Object.fromEntries(
    [...names].flatMap((name) => {
      const by = (after[name] ?? 0) - (before[name] ?? 0)
      return Math.abs(by) > 1e-9 ? [[name, by] as const] : []
    })
  )
  const side = affix === 'prefix' ? 'prefix' : 'suffix'
  return { affix: side, group: String(group ?? ''), lines: texts(lines), delta }
}
