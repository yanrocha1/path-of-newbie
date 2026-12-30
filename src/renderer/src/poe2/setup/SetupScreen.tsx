import { useEffect, useRef, useState } from 'react'
import type { AgentFaceId } from '../../../../shared/poe2/player'
import { BOT_OF_FACE } from '../agent/bot-look'
import camp from '../assets/acampamento.webp'
import table from '../assets/mesa.webp'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { Brand } from '../shell/Brand'
import { Bot } from '../system/Bot'
import { Button } from '../system/Button'
import { useText } from '../i18n/use-text'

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

/** Sizes come rounded. */
const HIDDEN_PX = 2
/** Of what is in sight, so that the last lines read are still there. */
const STEP = 0.7

/** Whether more waits below, whichever of the two scrolls, and the way down. */
function useMoreBelow(): {
  page: React.RefObject<HTMLElement | null>
  /** In a low window the footer is always in sight; in the others it scrolls with the rest. */
  moreIn: 'page' | 'roll' | null
  goDown: () => void
} {
  const page = useRef<HTMLElement>(null)
  const [moreIn, setMoreIn] = useState<'page' | 'roll' | null>(null)
  const parts = (): HTMLElement[] => {
    const main = page.current
    return main ? [main, main.querySelector<HTMLElement>('.setup-roll')!] : []
  }
  const below = (part: HTMLElement): number =>
    getComputedStyle(part).overflowY === 'auto'
      ? part.scrollHeight - part.clientHeight - part.scrollTop
      : 0
  useEffect(() => {
    const look = (): void => {
      const part = parts().find((one) => below(one) > HIDDEN_PX)
      setMoreIn(part ? (part === page.current ? 'page' : 'roll') : null)
    }
    const sizes = new ResizeObserver(look)
    const inside = new MutationObserver(look)
    parts().forEach((part) => {
      sizes.observe(part)
      part.addEventListener('scroll', look, { passive: true })
    })
    parts()
      .slice(1)
      .forEach((roll) => {
        ;[...roll.children].forEach((child) => sizes.observe(child))
        inside.observe(roll, { childList: true, subtree: true })
      })
    look()
    return () => {
      sizes.disconnect()
      inside.disconnect()
      parts().forEach((part) => part.removeEventListener('scroll', look))
    }
  }, [])
  const goDown = (): void => {
    const part = parts().find((one) => below(one) > HIDDEN_PX)
    part?.scrollBy({ top: part.clientHeight * STEP })
  }
  return { page, moreIn, goDown }
}

/** What a step says, and its buttons: in a low window only the first part scrolls, and says so. */
export function SetupPage(props: {
  footer: React.ReactNode
  children: React.ReactNode
}): React.JSX.Element {
  const { t } = useText()
  const { page, moreIn, goDown } = useMoreBelow()
  const more = (
    <div className="setup-more" data-in={moreIn}>
      <Button symbol="down" onClick={goDown}>
        {t('setupMore')}
      </Button>
    </div>
  )
  return (
    <main ref={page}>
      <div className="setup-roll">{props.children}</div>
      {moreIn === 'page' ? more : null}
      {props.footer || moreIn === 'roll' ? (
        <footer>
          {props.footer}
          {moreIn === 'roll' ? more : null}
        </footer>
      ) : null}
    </main>
  )
}

/** A title whose words in ember are between asterisks. */
export function titleParts(title: string): { title: string; ember?: string; after?: string } {
  const [before = '', ember, after = ''] = title.split('*').map((part) => part.trim())
  return ember ? { title: before, ember, ...(after ? { after } : {}) } : { title: before }
}
