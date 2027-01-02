import type { Poe2Build } from '../../../shared/poe2/build'
import { headOfItem } from '../../../shared/poe2/copied-item'
import type { Poe2PhaseReading, Poe2PhaseSelection } from '../../../shared/poe2/engine'
import {
  isJewelSlot,
  jewelsOf,
  OWN_SLOTS,
  placesFor,
  type OwnPlace,
  type OwnSlot,
  type WornPiece
} from '../../../shared/poe2/live'
import { readCopiedPiece, type CopiedPiece } from '../engine/build-copied-piece'
import type { DressedBuild } from '../engine/pob-engine-loan'
import type { PobEngineService } from '../engine/pob-engine-service'
import { phaseSelectionKey } from '../engine/pob-engine-summary-sync'
import { placeOfJewel } from '../../../shared/poe2/live/jewel-place'
import type { PersonRewards } from '../../../shared/poe2/leveling/person-rewards'
import { dressedAs } from './dress-engine'
import type { SaidAttributes } from './own-attributes'
import { socketsOf } from './own-jewels'
import type { PassivePoints } from './passive-points'

/** The person as far as the app knows: the stage lends the rest. */
export type OwnForCopied = {
  readonly stage: Poe2PhaseSelection
  readonly level: number | null
  readonly points: { readonly taken: readonly number[]; readonly all: PassivePoints } | null
  readonly pieces: readonly WornPiece[]
  readonly said?: SaidAttributes | null
  /** The bonuses of the campaign. Without it the build answers for itself, with those of its file. */
  readonly rewards?: PersonRewards
  /** The pieces of that stage in the build, by the number of their set. */
  readonly itemSetId?: string
  /** The text of their build, when it is not the one on the screens. Then only that one answers. */
  readonly xml?: string | null
  /** The build stands in for something of them: their level, their tree or a piece. */
  readonly lent?: boolean
}

/** Says of a person whether the build has to stand in for something of theirs. */
export function withLent(build: Poe2Build, has: OwnForCopied): OwnForCopied {
  const slots = build.sets.items.find(({ id }) => id === has.itemSetId)?.slots ?? {}
  const isKept = (slot: OwnSlot): boolean => has.pieces.some((piece) => piece.slot === slot)
  const lent =
    has.level === null || !has.points || OWN_SLOTS.some((slot) => slots[slot] && !isKept(slot))
  return { ...has, lent }
}

export type OwnCopied = {
  readonly reading: Poe2PhaseReading<CopiedPiece>
  /** The places where the item was measured against a piece of theirs. */
  readonly mine: readonly OwnPlace[]
  /** The tree of the person could not be read, and the one of the build took its place. */
  readonly lent?: boolean
}

const stopped = (
  reason: Extract<OwnCopied['reading'], { reason: unknown }>['reason']
): OwnCopied => ({
  reading: { status: 'not-calculated', reason },
  mine: []
})

const isOfJewel = (places: readonly OwnPlace[]): boolean => places.some(isJewelSlot)

type Measure = (
  text: string,
  signal: AbortSignal,
  has: OwnForCopied,
  places: readonly OwnPlace[]
) => Promise<OwnCopied | null>

/** With a jewel of theirs known, the other sockets are too. While one is empty nothing has to come out,
 *  so the full ones are only compared once none is, or with the one this takes the place of: itself
 *  before a change, or one more than the game allows. */
function jewelPlaces({ points, pieces }: OwnForCopied, text: string): readonly OwnPlace[] {
  const sockets = points ? socketsOf({ taken: points.taken, points: points.all }) : []
  const jewels = jewelsOf(pieces).filter(({ slot }) => sockets.includes(slot))
  const empty = sockets.filter((socket) => !jewels.some(({ slot }) => slot === socket))
  if (jewels.length === 0) {
    return []
  }
  const place = placeOfJewel({
    text,
    isAllRead: true,
    sockets,
    textIn: (socket) => jewels.find(({ slot }) => slot === socket)?.text
  })
  if (place.is === 'renew') {
    return [place.slot]
  }
  return place.is === 'ask' && place.why === 'limit'
    ? place.among
    : empty.length > 0
      ? empty
      : sockets
}

/** Measures a copied item against the pieces the person said they wear, and against nothing else. Null
 *  when they kept none where this item goes, or the engine reads none of those. */
export const ownCopied = (service: Pick<PobEngineService, 'borrowAs'>) =>
  onTheirPieces(async (text, signal, has, places) => {
    const dressed = dressedAs(has)
    const read = await service.borrowAs<OwnCopied | null, readonly OwnPlace[]>(
      dressed,
      signal,
      async (engine, mine) => {
        const only = isOfJewel(places) ? places : mine.filter((slot) => places.includes(slot))
        if (only.length === 0) {
          return null
        }
        const values = await engine.read((send) => readCopiedPiece(send, text, only))
        return {
          reading: { status: 'calculated', phaseKey: phaseSelectionKey(dressed.phase), values },
          mine: only
        }
      }
    )
    return read && 'reason' in read ? stopped(read.reason) : read
  })

/** The same for one nobody is waiting for: each question has its own turn, so an item copied meanwhile
 *  and the screens never wait for the whole of it. */
export const ownCopiedInTurns = (service: Pick<PobEngineService, 'readAs'>) =>
  onTheirPieces(async (text, signal, has, places) => {
    let only = isOfJewel(places)
      ? places
      : places.filter((slot) => has.pieces.some((piece) => piece.slot === slot))
    while (only.length > 0) {
      const asked = only
      const dressed: DressedBuild<readonly OwnPlace[]> = {
        ...dressedAs(has),
        serves: (mine) => {
          if (isOfJewel(places)) {
            return true
          }
          only = asked.filter((slot) => mine.includes(slot))
          return only.length === asked.length
        }
      }
      const reading = await service.readAs(
        dressed,
        (send) => readCopiedPiece(send, text, asked),
        signal
      )
      // The engine does not know one of their pieces: only the other places say something.
      if (reading.status === 'calculated' || only.length === asked.length) {
        return { reading, mine: only }
      }
    }
    return null
  })

const onTheirPieces =
  (measure: Measure) =>
  async (
    text: string,
    signal: AbortSignal,
    has: OwnForCopied | null
  ): Promise<OwnCopied | null> => {
    const { kind } = headOfItem(text)
    const places: readonly OwnPlace[] =
      kind !== 'jewel' ? placesFor(kind) : has ? jewelPlaces(has, text) : []
    const isKnown = isOfJewel(places) || has?.pieces.some(({ slot }) => places.includes(slot))
    if (!has || !isKnown) {
      return null
    }
    const found = await measure(text, signal, has, places)
    const { reading } = found ?? {}
    // What fails only with the person's own tree may still be measured with the one of the build.
    // Without their own tree nobody knows their sockets.
    if (
      has.points &&
      !isOfJewel(places) &&
      reading?.status === 'not-calculated' &&
      reading.reason === 'engine-error'
    ) {
      const again = await measure(text, signal, { ...has, points: null }, places)
      return again && { ...again, lent: true }
    }
    return found
  }
