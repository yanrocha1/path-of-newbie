import { SIDE_PANEL, type Rect } from '../../../../shared/poe2/windows/whole'
import { Drawing } from '../copied-item/CopiedDrawing'
import type { Poe2Texts } from '../i18n/texts'
import { SEARCHED_CARD } from './example-copy'

/** Where the copied item is in the bag, at a height of 1080. */
const ITEM = { fromRight: 380, top: 700 }
const WORN = ['weapon', 'helmet', 'offhand', 'gloves', 'body', 'boots', 'belt'] as const

/** The pointer over the copied item, as main has it. */
export const cursorIn = (game: Rect): { x: number; y: number } => {
  const unit = game.height / 1080
  return {
    x: Math.round(game.x + game.width - ITEM.fromRight * unit),
    y: Math.round(game.y + ITEM.top * unit)
  }
}

/** The screen of the game with the bag and the stash open: our own drawing, that only says where they are. */
export function GameScene(props: {
  game: Rect
  texts: Poe2Texts
  children?: React.ReactNode
}): React.JSX.Element {
  const { game, texts, children } = props
  const unit = game.height / 1080
  return (
    <div
      className="game-scene"
      style={
        {
          width: game.width,
          height: game.height,
          '--game': `${unit}px`,
          '--side-panel': `${SIDE_PANEL * unit}px`
        } as React.CSSProperties
      }
    >
      <i data-is="orb" />
      <i data-is="orb" data-side="right" />
      <i data-is="skills" />
      <div data-is="panel">
        <b>{texts.t('gameStash')}</b>
        <i data-is="cells" />
      </div>
      <div data-is="panel" data-side="right">
        <b>{texts.t('gameBag')}</b>
        {WORN.map((slot) => (
          <i key={slot} data-is="worn" data-slot={slot} />
        ))}
        <i data-is="cells" />
        <span data-is="item">
          <Drawing head={SEARCHED_CARD.head} />
        </span>
      </div>
      {children}
    </div>
  )
}
