import { useMemo } from 'react'
import { baseInWords } from '../../../../shared/poe2/build/base-in-words'
import { kindInWords } from '../../../../shared/poe2/build/kind-in-words'
import type { ItemSlot } from '../../../../shared/poe2/highlight-targets'
import { useGameWords } from '../game-tip/use-game-words'
import { PLACE_KIND } from '../shell/PieceFigure'
import { stageOf, usePlannerPlan } from './author-notes'
import { itemKind, type ItemKind } from './item-look'
import { usePhases } from './PhaseStrip'
import { NO_ART, pieceArt, type PieceArt } from './piece-art'
import { usualFlask } from './usual-flask'

/** What the author's words ask for in a place the file names no piece in. */
export type WrittenPiece = {
  readonly art: PieceArt
  /** Null when a hand may hold several kinds and the words do not say which. */
  readonly kind: ItemKind | null
  /** The short name the words give, if any. */
  readonly name: string | null
}

/** By the base the author names, or the kind of piece, or a flask anybody has at that level. */
export function useWrittenPiece(): (slot: ItemSlot, place: string) => WrittenPiece {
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
      const textsOf = (some: typeof notes): readonly string[] => some.map(({ text }) => text)
      const atTheEnd = notes.filter(({ to }) => to >= until)
      const base = baseInWords(textsOf(notes), place, words)
      // One they name only for the beginning of the stage is not the one of the stage.
      const named = baseInWords(textsOf(atTheEnd), place, words) === base ? base : null
      const said = kindInWords(textsOf(atTheEnd.length > 0 ? atTheEnd : notes), place)
      const isHand = slot === 'weapon' || slot === 'offhand'
      const flask = slot === 'lifeFlask' || slot === 'manaFlask' ? usualFlask(slot, level) : null
      const drawn = named ?? flask
      return {
        art: drawn === null ? NO_ART : pieceArt({ isUnique: false, name: null, base: drawn }),
        kind: (named === null ? null : itemKind(named)) ?? (isHand ? said.kind : PLACE_KIND[slot]),
        name: named ? words.name('bases', named) : said.name
      }
    }
  }, [plan, shown, words])
}
