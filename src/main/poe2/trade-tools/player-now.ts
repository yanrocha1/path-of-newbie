import type { WantedItem } from '../../../shared/poe2/trade-tools'
import { saidLevel } from '../../../shared/poe2/build/build-view'
import type { LiveState } from '../../../shared/poe2/live'
import type { Poe2BuildStore } from '../build/build-store'
import { getDefaultFloatingWorkspacePath } from '../../ipc/worktrees/floating-workspace-directory'
import { readCompanionChoices } from '../companion-folder'
import { playedReader, type Played } from '../live/played'

/** What the character can use, as far as the app knows and the AI may hear. */
export type PlayerNow = {
  readonly level: number | null
  readonly str: number | null
  readonly dex: number | null
  readonly int: number | null
  /** The attributes are the build's, made for this level, which the character has not reached; so is the
   *  level itself when the game told of none. */
  readonly buildLevel: number | null
}
export const NOT_KNOWN: PlayerNow = {
  level: null,
  str: null,
  dex: null,
  int: null,
  buildLevel: null
}

export function playerFrom(
  { who, saved }: Pick<Played, 'who' | 'saved'>,
  live: LiveState
): PlayerNow {
  if (who.is === 'which-character' || who.is === 'which-build') {
    return NOT_KNOWN
  }
  // The same rule as what the AI is told of the game: nothing of the log against the person's will.
  const level = live.on && live.ai === 'on' ? (live.character?.level ?? null) : null
  const build = saved?.build
  const stats = build?.savedFileStats.stats ?? {}
  // A guide says where it ends, and a file may be left at level 1: neither is of who plays.
  const planned = build ? saidLevel(build) : null
  const attributes = {
    str: stats.Str ?? null,
    dex: stats.Dex ?? null,
    int: stats.Int ?? null
  }
  const isOfBuild = level === null || Object.values(attributes).some((one) => one !== null)
  return {
    ...attributes,
    level: level ?? planned,
    buildLevel: isOfBuild && planned !== null && planned > (level ?? 0) ? planned : null
  }
}

export function playerReader(
  store: Pick<Poe2BuildStore, 'getSaved' | 'listKept' | 'openKept'>,
  state: () => LiveState,
  /** The AI's own folder, where the person's choices are. */
  folder: () => string = getDefaultFloatingWorkspacePath
): () => Promise<PlayerNow> {
  const played = playedReader(store, state)
  return async () => {
    const { character } = await readCompanionChoices(folder())
    return character === 'build' ? playerFrom(await played(), state()) : NOT_KNOWN
  }
}

/** What is asked for, up to what the player has. What the AI said goes before what the app knows: the player
 *  may have told it something newer. */
export function forPlayer(asked: WantedItem, player: PlayerNow) {
  const { max_level, max_strength, max_dexterity, max_intelligence } = asked.numbers
  const most = {
    level: max_level ?? player.level,
    str: max_strength ?? player.str,
    dex: max_dexterity ?? player.dex,
    int: max_intelligence ?? player.int
  }
  const wanted: WantedItem = {
    ...asked,
    numbers: {
      ...asked.numbers,
      ...(most.level !== null && { max_level: most.level }),
      ...(most.str !== null && { max_strength: most.str }),
      ...(most.dex !== null && { max_dexterity: most.dex }),
      ...(most.int !== null && { max_intelligence: most.int })
    }
  }
  return { most, wanted }
}
