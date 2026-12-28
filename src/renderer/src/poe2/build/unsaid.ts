import { useMemo } from 'react'
import type { ItemSlot } from '../../../../shared/poe2/highlight-targets'
import { ownPieceIn } from '../../../../shared/poe2/live'
import type { PlayingUnsaid } from '../../../../shared/poe2/windows/playing'
import { useOwnPieces } from '../live/own-pieces-store'
import { usePlannerPlan } from './author-notes'
import { useShownCharacter } from './shown-character'

/** The places everybody fills: a second hand, flasks and charms may be empty by choice. */
const USUAL: readonly ItemSlot[] = [
  'weapon',
  'helmet',
  'body',
  'gloves',
  'boots',
  'belt',
  'amulet',
  'ring1',
  'ring2'
]

/** With most of them known, what is left is for the empty places to say. */
const MOST_LEFT = USUAL.length / 2

/** What the planner's file does not bring and neither the game nor the person said yet. */
export function useUnsaid({ level: asksLevel } = { level: true }): PlayingUnsaid | null {
  const isPlanner = usePlannerPlan() !== null
  const level = useShownCharacter()?.level ?? null
  const worn = useOwnPieces(({ pieces }) => pieces.worn)
  return useMemo(() => {
    const unsaid = {
      level: asksLevel && level === null,
      pieces: USUAL.filter((slot) => ownPieceIn(worn, 1, slot) === null).length > MOST_LEFT
    }
    return isPlanner && (unsaid.level || unsaid.pieces) ? unsaid : null
  }, [isPlanner, asksLevel, level, worn])
}
