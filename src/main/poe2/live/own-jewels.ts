import { inTheTree, jewelSlot, type JewelSlot, type WornPiece } from '../../../shared/poe2/live'
import type { LiveDesk } from './live-desk-type'
import type { OwnCharacter } from './own-numbers'
import type { ownPieces } from './own-pieces'

type Tree = Pick<OwnCharacter, 'taken' | 'points'> | null

/** The jewel sockets among the points of the person. */
export const socketsOf = (tree: Tree): readonly JewelSlot[] =>
  (tree?.taken ?? []).filter((id) => tree?.points.byId.get(id)?.isSocket).map(jewelSlot)

/** What the person wears, for all that counts it: a jewel only while its socket is taken. */
export const countedPieces = (
  desk: Pick<LiveDesk, 'own' | 'pointsOf'>,
  pieces: Pick<ReturnType<typeof ownPieces>, 'texts' | 'textsOf'>
) => ({
  sockets: (): readonly JewelSlot[] => socketsOf(desk.own()),
  // Last, so that the sockets are of the character the texts are of.
  texts: async (): Promise<readonly WornPiece[]> =>
    pieces.texts().then((worn) => inTheTree(worn, desk.own()?.taken ?? null)),
  textsOf: async (character: string): Promise<readonly WornPiece[]> =>
    pieces
      .textsOf(character)
      .then((worn) => inTheTree(worn, desk.pointsOf(character)?.taken ?? null))
})
