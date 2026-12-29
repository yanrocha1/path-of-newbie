import type { AgentFaceId } from '../../../../shared/poe2/player'
import { BOT_OF_FACE } from '../agent/bot-look'
import camp from '../assets/acampamento.webp'
import table from '../assets/mesa.webp'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { Brand } from '../shell/Brand'
import { Bot } from '../system/Bot'
import '../styles/poe2-setup.css'

const PAINTINGS = { camp, table } as const

/** Behind the words, unless the person took the art out. */
export function Painting(props: {
  of: keyof typeof PAINTINGS
  /** The bot of the person, by the fire. */
  bot?: AgentFaceId | null
}): React.JSX.Element | null {
  const { of, bot } = props
  const hasArt = usePoe2Preferences((state) => state.art !== 'off')
  return hasArt ? (
    <div className="setup-art" data-painting={of} aria-hidden="true">
      <img src={PAINTINGS[of]} alt="" />
      {bot && of === 'camp' ? <Bot look={BOT_OF_FACE[bot]} silent /> : null}
    </div>
  ) : null
}

/** A screen of its own, before the app or over it: the brand, the words at the left and a painting. */
export function SetupScreen(props: {
  ref?: React.Ref<HTMLDivElement>
  step: string
  painting: keyof typeof PAINTINGS
  bot?: AgentFaceId | null
  /** At the end of the top line. */
  aside?: React.ReactNode
  children: React.ReactNode
}): React.JSX.Element {
  const { ref, step, painting, bot, aside, children } = props
  return (
    <div ref={ref} className="setup" data-step={step}>
      <Painting of={painting} bot={bot} />
      <header>
        <Brand />
        {aside}
      </header>
      {children}
    </div>
  )
}

/** What a step says, and its buttons: in a low window only the first part scrolls. */
export function SetupPage(props: {
  footer: React.ReactNode
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <main>
      <div className="setup-roll">{props.children}</div>
      {props.footer ? <footer>{props.footer}</footer> : null}
    </main>
  )
}

/** A title whose words in ember are between asterisks. */
export function titleParts(title: string): { title: string; ember?: string; after?: string } {
  const [before = '', ember, after = ''] = title.split('*').map((part) => part.trim())
  return ember ? { title: before, ember, ...(after ? { after } : {}) } : { title: before }
}
