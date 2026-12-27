import type { GameOfGuide } from '../../../shared/poe2/leveling'
import { plannerGameDataReader } from '../build/planner-game-data'
import { itemBaseReader } from '../build-tools/item-bases'
import { gemLevelsOf } from '../live/level-seen'

/** What the guide is read with, all from the lists that come with the engine. */
export function guideGameReader(pobRoot: string): () => Promise<GameOfGuide> {
  const readGame = plannerGameDataReader(pobRoot)
  const readBases = itemBaseReader(pobRoot)
  return async () => {
    const [game, bases] = await Promise.all([readGame(), readBases()])
    const free = new Set([
      ...game.starts.keys(),
      ...[...game.nodes.values()].flatMap(({ id, ascendancy }) => (ascendancy ? [id] : []))
    ])
    return {
      gems: gemLevelsOf(game),
      baseLevel: (base) => bases.get(base)?.level ?? null,
      isFree: (point) => free.has(point)
    }
  }
}
