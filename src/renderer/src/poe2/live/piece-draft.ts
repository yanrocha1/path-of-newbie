import { create } from 'zustand'
import type { OwnSlot, WornPiece } from '../../../../shared/poe2/live'
import { useOwnPieces } from './own-pieces-store'
import type { BoardPiece } from './PieceBoard'

/** `partly`: some of its lines were not understood. `id`: of the card it came in. */
type Copy = BoardPiece & Pick<WornPiece, 'text'> & { readonly partly: boolean; readonly id: string }
export type Copied = readonly (Copy & { readonly slot: OwnSlot })[]

const NONE: Copied = []

/** What was copied and not kept yet, so that closing the window does not lose it, and of which
 *  character. While nobody was known it is of nobody: then it is for who comes. */
export const usePieceDraft = create<{ copied: Copied; of: string | null }>(() => ({
  copied: NONE,
  of: null
}))

type Draft = ReturnType<typeof usePieceDraft.getState>

/** What was copied for one character is not for another. */
const seenBy = (character: string | null, { copied, of }: Draft): Copied =>
  character === null || of === null || of === character ? copied : NONE

/** What was copied, as the character on the screen may see it. */
export function useCopies(): Copied {
  const character = useOwnPieces(({ pieces }) => pieces.character)
  return usePieceDraft((draft) => seenBy(character, draft))
}

/** The other character's copies give way only when this one has some. */
export function changeCopies(to: (before: Copied) => Copied): void {
  const { character } = useOwnPieces.getState().pieces
  usePieceDraft.setState((draft) => {
    const before = seenBy(character, draft)
    const copied = to(before)
    return copied === before ? draft : { copied, of: character ?? draft.of }
  })
}

/** Who comes first after nobody was known has them from then on, with the window open or not. */
useOwnPieces.subscribe(({ pieces: { character } }) => {
  const { copied, of } = usePieceDraft.getState()
  if (character !== null && of === null && copied.length > 0) {
    usePieceDraft.setState({ of: character })
  }
})
