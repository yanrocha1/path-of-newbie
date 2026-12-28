import { useId } from 'react'
import candle from '../assets/bots/candle.svg?raw'
import chest from '../assets/bots/chest.svg?raw'
import flask from '../assets/bots/flask.svg?raw'
import helmet from '../assets/bots/helmet.svg?raw'
import owl from '../assets/bots/owl.svg?raw'
import skull from '../assets/bots/skull.svg?raw'
import stone from '../assets/bots/stone.svg?raw'
import toad from '../assets/bots/toad.svg?raw'
import { useText } from '../i18n/use-text'
import { Drawing, type Art } from './Drawing'

/** The eight drawings, called by what they are: the name of a bot is given by the person. They are
 *  to be drawn again: a new one, image or SVG, only changes its line here (and its words). */
const DRAWINGS = {
  candle: { art: { svg: candle } as Art, said: 'botCandle' },
  stone: { art: { svg: stone } as Art, said: 'botStone' },
  chest: { art: { svg: chest } as Art, said: 'botChest' },
  flask: { art: { svg: flask } as Art, said: 'botFlask' },
  skull: { art: { svg: skull } as Art, said: 'botSkull' },
  helmet: { art: { svg: helmet } as Art, said: 'botHelmet' },
  toad: { art: { svg: toad } as Art, said: 'botToad' },
  owl: { art: { svg: owl } as Art, said: 'botOwl' }
} as const

export type BotLook = keyof typeof DRAWINGS
export const BOT_LOOKS = Object.keys(DRAWINGS) as BotLook[]

/** From 32 px up. It moves for a moment under the mouse or the keyboard, and while it answers. */
export function Bot(props: {
  look: BotLook
  size?: number
  /** The name of the bot is already beside it. */
  silent?: boolean
  moving?: boolean
}): React.JSX.Element {
  const { t } = useText()
  const { look, size = 38, silent, moving } = props
  const { art, said } = DRAWINGS[look]
  // The same bot may be there twice, and a hidden one would take the glass away from the other.
  const glass = `glass${useId().replace(/\W/g, '')}`
  return (
    <Drawing
      art={'svg' in art ? { svg: art.svg.replaceAll('glass', glass) } : art}
      look={look}
      size={size}
      moving={moving}
      said={silent ? undefined : t(said)}
    />
  )
}
