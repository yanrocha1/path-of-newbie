import {
  EMPTY,
  currentAtlas,
  currentAtlasId,
  currentOwner,
  newLabel,
  otherNames,
  namesOf,
  ownAtlas,
  saveTied,
  useAtlasStore
} from './atlas-store'
import { newId, own } from './atlas-whose'
import { useLeague } from './game-in-atlas'
import { atlasApart } from './league-atlas'

/** The person says that this build is played in another league. Its own points stay with it: what was marked
 *  with it on the screen, and what the game told of who plays it. */
export function setOtherLeague(): void {
  const owner = currentOwner()
  if (!owner) {
    return
  }
  const { atlases, of, guessed } = useAtlasStore.getState()
  const { mine: players } = useLeague.getState()
  const id = currentAtlasId()
  const isOfTwo = otherNames().some((name) => own(of, name) === id)
  const seen = currentAtlas()
  const apart = isOfTwo ? newId(atlases, owner) : id
  const label = isOfTwo ? '' : ownAtlas().label
  saveTied(apart, {
    atlases: {
      ...atlases,
      [apart]: {
        ...atlasApart(seen, isOfTwo ? EMPTY : ownAtlas(), players),
        label: label || newLabel(owner),
        level: owner.level,
        at: new Date().toISOString()
      }
    },
    of: { ...of, ...namesOf(owner, apart) },
    guessed
  })
}

/** The way back. Whatever the points say, the person knows better. */
export function setSameLeague(): void {
  const id = currentAtlasId()
  const { apart = {}, atlases, of, guessed } = useAtlasStore.getState()
  const { mine, last } = useLeague.getState()
  const { isOtherLeague: _isOther, players: _players, ...rest } = ownAtlas()
  const players = [...new Set([...mine, ...last])]
  const left = Object.entries(apart).flatMap(([one, others]): [string, readonly string[]][] => {
    const still = mine.includes(one) ? [] : others.filter((who) => !mine.includes(who))
    return still.length > 0 ? [[one, still]] : []
  })
  saveTied(
    id,
    {
      atlases: { ...atlases, [id]: { ...rest, ...(players.length > 0 ? { players } : {}) } },
      of,
      guessed
    },
    { apart: left.length > 0 ? Object.fromEntries(left) : undefined }
  )
}
