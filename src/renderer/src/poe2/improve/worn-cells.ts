import { useMemo } from 'react'
import {
  isHandTaken,
  isSaidBare,
  OWN_SLOTS,
  ownPieceIn,
  socketOf,
  type OwnPlace
} from '../../../../shared/poe2/live'
import { headOfItem, itemFromText } from '../../../../shared/poe2/copied-item'
import { placeOf } from '../../../../shared/poe2/live/worn-place'
import type { Poe2PieceWish } from '../../../../shared/poe2/engine'
import type { ImproveState } from '../../../../shared/poe2/improve'
import {
  judgePiece,
  NO_SPACE,
  type Judged,
  type PieceKnown,
  type PieceReport,
  type PieceSpace
} from '../../../../shared/poe2/improve/piece-verdict'
import { emptyPlace, pieceShown, type ShownItem } from '../build/shown-item'
import { useGoalItems } from '../build/goal-items'
import { useOwnItems } from '../build/own-items'
import { useGameWords } from '../game-tip/use-game-words'
import { useText } from '../i18n/use-text'
import { useSocketed } from '../live/own-jewels'
import { useOwnPieces } from '../live/own-pieces-store'
import { placeWord } from '../live/slot-words'

export type WornCell = Judged & {
  readonly slot: OwnPlace
  readonly item: ShownItem
  readonly report: PieceReport | null
  readonly space: PieceSpace
  /** The weapon in the other hand takes both. */
  readonly isTaken: boolean
}

const WITH_QUALITY = /^(?:Weapon|Helmet|Body Armour|Gloves|Boots)/
const MOST_QUALITY = 20

/** Only what the text of the game leaves no doubt of: with a rune inside, it does not say how many are
 *  still empty. */
export function spaceIn(slot: string, text: string | undefined): PieceSpace {
  if (text === undefined || !WITH_QUALITY.test(slot)) {
    return NO_SPACE
  }
  const { corrupted, runeLines, header, quality } = itemFromText(slot, text)
  const isFixed = corrupted || header?.mirrored === true
  return isFixed
    ? NO_SPACE
    : {
        sockets: runeLines.length > 0 ? 0 : (header?.sockets ?? 0),
        // What goes beside a bow takes none.
        quality: headOfItem(text).kind === 'quiver' ? 0 : Math.max(0, MOST_QUALITY - (quality ?? 0))
      }
}

/** Every place of the character with what the app has to say of it, the sockets of the tree too. */
export function useWornCells(
  state: ImproveState,
  of: 'person' | 'build',
  /** The step about each place. */
  stepIn: (slot: string) => { isFirst: boolean; wishes: readonly Poe2PieceWish[] } | null
): readonly WornCell[] {
  const { t } = useText()
  const words = useGameWords()
  const ownIn = { 1: useOwnItems(1), 2: useOwnItems(2) } as const
  const goalIn = { 1: useGoalItems({ weaponSet: 1 }), 2: useGoalItems({ weaponSet: 2 }) } as const
  const { worn, bare } = useOwnPieces(({ pieces }) => pieces)
  const { sockets, mine } = useSocketed()
  const reports = 'pieces' in state ? state.pieces : undefined
  const bySlot = useMemo(() => new Map(reports?.map((one) => [one.slot, one])), [reports])
  const about = 'about' in state ? state.about : null
  const search =
    state.status === 'working'
      ? 'working'
      : state.status === 'ready'
        ? state.stopped
          ? 'stopped'
          : 'done'
        : 'none'
  const judge = (
    slot: OwnPlace,
    is: PieceKnown['is'],
    space: PieceSpace
  ): Pick<WornCell, 'report' | 'space' | keyof Judged> => {
    const report = bySlot.get(slot) ?? null
    return {
      report,
      space,
      ...judgePiece({
        slot,
        is,
        report,
        space,
        step: stepIn(slot),
        search,
        lacksPieces: about?.withoutPieces === true,
        knowsDamage: !about?.unknownDamage
      })
    }
  }
  const onBody = OWN_SLOTS.map((slot): WornCell => {
    const set = slot.endsWith('Swap') ? 2 : 1
    const place = placeOf(slot)!
    const item = (of === 'person' ? ownIn : goalIn)[set](place)
    const text = of === 'person' ? ownPieceIn(worn, set, place)?.text : undefined
    const isTaken = of === 'person' && isHandTaken(worn, set, place)
    const isBare = isTaken || isSaidBare(bare, set, place)
    return {
      slot,
      item,
      isTaken,
      ...judge(
        slot,
        item.name !== null ? 'worn' : isBare ? 'bare' : of === 'build' ? 'not-said' : 'unknown',
        spaceIn(slot, text)
      )
    }
  })
  const jewels = (of === 'person' ? sockets : []).map((socket): WornCell => {
    const slot: OwnPlace = `Jewel ${socket}`
    const jewel = mine.find((one) => socketOf(`Jewel ${one.socket}`) === socket)
    const slotName = t(placeWord(slot))
    return {
      slot,
      item: jewel
        ? pieceShown({ t, words }, jewel.item, { slotName, pointable: false, mine: true })
        : emptyPlace(slotName, ''),
      isTaken: false,
      ...judge(slot, jewel ? 'worn' : 'unknown', NO_SPACE)
    }
  })
  return [...onBody, ...jewels]
}
