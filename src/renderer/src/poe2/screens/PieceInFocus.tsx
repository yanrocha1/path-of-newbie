import { useRef, type ReactNode } from 'react'
import type { ShownItem } from '../build/shown-pieces'
import { useText } from '../i18n/use-text'
import { useMoveOnChange } from '../motion/use-motion'
import { ANOTHER, SHORT } from '../motion/use-opens'
import { GamePicture } from '../pictures/GamePicture'
import { ItemImage } from '../shell/item-images'
import { Silhouette } from '../shell/Silhouette'
import { RuledTitle } from './Panel'
import '../styles/poe2-focus.css'

const NUMBERS = /([+−-]?\d+(?:[.,]\d+)*%?)/

/** The game's own words, with the numbers easy to find. */
function Line({ text }: { text: string }): React.JSX.Element {
  return (
    <p>
      {text.split(NUMBERS).map((part, index) => (index % 2 ? <b key={index}>{part}</b> : part))}
    </p>
  )
}

function Lines(props: { title?: string; lines: readonly string[] }): React.JSX.Element | null {
  return props.lines.length === 0 ? null : (
    <div className="piece-lines">
      {props.title ? <h4>{props.title}</h4> : null}
      {props.lines.map((line, index) => (
        <Line key={index} text={line} />
      ))}
    </div>
  )
}

/** Everything the file says of one piece. `children`: what the engine measured of it. */
export function PieceInFocus(props: {
  item: ShownItem | null
  children?: ReactNode
}): React.JSX.Element {
  const { item } = props
  const { t } = useText()
  const piece = useRef<HTMLElement>(null)
  useMoveOnChange(piece, item ? `${item.slotName} ${item.name}` : undefined, ANOTHER, SHORT)
  if (!item) {
    return (
      <section className="piece">
        <RuledTitle>{t('pieceInFocus')}</RuledTitle>
        <p className="muted">{t('noPieces')}</p>
      </section>
    )
  }
  const { parts } = item
  const hasLines = item.lines.length + parts.runes.length > 0
  return (
    <section ref={piece} className={`piece ${item.rarity ?? ''}`} aria-live="polite">
      <div className="piece-case">
        {item.image ? (
          <ItemImage name={item.image} />
        ) : item.kind ? (
          <GamePicture of={item.picture ?? null}>
            <Silhouette kind={item.kind} />
          </GamePicture>
        ) : null}
        <small>{item.slotName}</small>
      </div>
      <header>
        <h2>{item.name}</h2>
        <small>{item.facts.join(' · ')}</small>
      </header>
      {props.children}
      <Lines title={t('runes')} lines={[...parts.runes, ...parts.runeLines]} />
      <Lines title={t('ofTheBase')} lines={parts.base} />
      <Lines title={t('ownBonuses')} lines={parts.own} />
      {hasLines || item.own ? null : <p className="muted">{t('noModifiers')}</p>}
    </section>
  )
}
