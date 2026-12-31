import { officialGem } from '../build/game-names'
import type { AskedAt } from '../live/level-news'
import { actOf } from './act-levels'
import type { ActGem, ActPiece, BuildAct, GameOfGuide } from './guide-acts'
import type { LevelingActId, LevelingText } from './leveling-types'

const WHY: LevelingText = {
  pt: 'É da build, e o jogo já deixa usar.',
  en: 'It is in the build, and the game already lets you use it.'
}

/** What of the first stage the game already lets somebody use in the acts before it. Only that: how
 *  to play those acts is what the guide does not say. */
export function readyBefore(
  game: Pick<GameOfGuide, 'gems'>,
  first: {
    readonly skills: AskedAt['skills']
    readonly pieces: readonly ActPiece[]
    readonly act: LevelingActId
  }
): ReadonlyMap<LevelingActId, NonNullable<BuildAct['ready']>> {
  const early = new Map<LevelingActId, { gems: ActGem[]; pieces: ActPiece[] }>()
  const of = (level: number): { gems: ActGem[]; pieces: ActPiece[] } | null => {
    const act = actOf(level)
    if (act >= first.act) {
      return null
    }
    const known = early.get(act) ?? { gems: [], pieces: [] }
    early.set(act, known)
    return known
  }
  for (const [gem, { gemId }] of first.skills) {
    const level = game.gems.usableFrom({ gemId, name: gem })
    if (level !== null && officialGem(gem) !== null) {
      of(level)?.gems.push({ gem, level: Math.max(1, level), instead: null, why: WHY })
    }
  }
  for (const piece of first.pieces) {
    if (piece.unique !== null && piece.level !== null) {
      of(piece.level)?.pieces.push({ ...piece, why: WHY })
    }
  }
  return early
}
