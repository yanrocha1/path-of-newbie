import type { AgentFaceId } from '../../../../shared/poe2/player'
import type { BotLook } from '../system/Bot'

/** The new drawing of each face the person could choose until now. */
export const BOT_OF_FACE: Record<AgentFaceId, BotLook> = {
  newbie: 'owl',
  ember: 'candle',
  chest: 'chest',
  flask: 'flask',
  skull: 'skull',
  helmet: 'helmet',
  toad: 'toad'
}
