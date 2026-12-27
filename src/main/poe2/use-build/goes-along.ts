import type { ownPieces } from '../live/own-pieces'
import type { playedReader } from '../live/played'
import type { GoesAlong } from './use-build-desk'

/** What the app knows of the person that a newer version of their build takes from the older one. */
export const personAlong = (
  played: ReturnType<typeof playedReader>,
  pieces: Pick<ReturnType<typeof ownPieces>, 'alsoFor'>
): Pick<GoesAlong, 'plays' | 'pieces'> => ({
  plays: async (build) => {
    const { who } = await played()
    return who.is === 'build' && who.build.id === build ? who.character.id : null
  },
  pieces: pieces.alsoFor
})
