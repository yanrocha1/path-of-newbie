import candle from '../assets/bots/candle.webp'
import chest from '../assets/bots/chest.webp'
import flask from '../assets/bots/flask.webp'
import helmet from '../assets/bots/helmet.webp'
import owl from '../assets/bots/owl.webp'
import skull from '../assets/bots/skull.webp'
import stone from '../assets/bots/stone.webp'
import toad from '../assets/bots/toad.webp'
import { useText } from '../i18n/use-text'
import { Drawing } from './Drawing'

/** The eight drawings, called by what they are: the name of a bot is given by the person. */
const DRAWINGS = {
  candle: { image: candle, said: 'botCandle' },
  stone: { image: stone, said: 'botStone' },
  chest: { image: chest, said: 'botChest' },
  flask: { image: flask, said: 'botFlask' },
  skull: { image: skull, said: 'botSkull' },
  helmet: { image: helmet, said: 'botHelmet' },
  toad: { image: toad, said: 'botToad' },
  owl: { image: owl, said: 'botOwl' }
} as const

export type BotLook = keyof typeof DRAWINGS
export const BOT_LOOKS = Object.keys(DRAWINGS) as BotLook[]

/** From 32 px up. */
export function Bot(props: {
  look: BotLook
  size?: number
  /** The name of the bot is already beside it. */
  silent?: boolean
  moving?: boolean
}): React.JSX.Element {
  const { t } = useText()
  const { look, size = 48, silent, moving } = props
  const { image, said } = DRAWINGS[look]
  return (
    <Drawing
      art={{ image, moves: true }}
      size={size}
      moving={moving}
      said={silent ? undefined : t(said)}
    />
  )
}
