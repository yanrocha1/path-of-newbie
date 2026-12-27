import { useMemo } from 'react'
import type { ItemSlot } from '../../../../shared/poe2/highlight-targets'
import { useGameWords } from '../game-tip/use-game-words'
import { stageOf, usePlannerPlan } from './author-notes'
import { baseInWords } from './base-in-words'
import { usePhases } from './PhaseStrip'
import { NO_ART, pieceArt, type PieceArt } from './piece-art'
import { usualFlask } from './usual-flask'

const pictureOfBase = (base: string | null): PieceArt =>
  base === null ? NO_ART : pieceArt({ isUnique: false, name: null, base })

/** For an empty place the author only wrote about: the base they name in it, or a flask anybody has at
 *  that level. It stays an empty place, with their words in its hint. */
export function useWrittenArt(): (slot: ItemSlot, place: string) => PieceArt {
  const plan = usePlannerPlan()
  const { shown } = usePhases()
  const words = useGameWords()
  return useMemo(() => {
    const { level, until } = stageOf(shown)
    return (slot, place) => {
      const notes = (plan?.notes ?? []).filter(
        ({ kind, about, from, to }) =>
          kind === 'item' && about === place && from <= until && to >= level
      )
      const named = (some: typeof notes): string | null =>
        baseInWords(
          some.map(({ text }) => text),
          place,
          words
        )
      const base = named(notes)
      // One they name only for the beginning of the stage is not the one of the stage.
      if (base !== null && named(notes.filter(({ to }) => to >= until)) === base) {
        return pictureOfBase(base)
      }
      return pictureOfBase(
        slot === 'lifeFlask' || slot === 'manaFlask' ? usualFlask(slot, level) : null
      )
    }
  }, [plan, shown, words])
}
