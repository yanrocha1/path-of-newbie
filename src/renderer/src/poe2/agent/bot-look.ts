import { AGENT_FACES, type AgentFaceId } from '../../../../shared/poe2/player'
import { BOT_LOOKS, type BotLook } from '../system/Bot'

/** The drawing of each face; the first two keep the name they were saved with. */
export const BOT_OF_FACE: Record<AgentFaceId, BotLook> = {
  newbie: 'owl',
  ember: 'candle',
  chest: 'chest',
  flask: 'flask',
  skull: 'skull',
  helmet: 'helmet',
  toad: 'toad',
  stone: 'stone'
}

/** Every one to choose from, in the order they are shown. */
export const FACES: readonly { id: AgentFaceId; look: BotLook }[] = AGENT_FACES.map((id) => ({
  id,
  look: BOT_OF_FACE[id]
})).sort((one, other) => BOT_LOOKS.indexOf(one.look) - BOT_LOOKS.indexOf(other.look))
