import { useMemo, useRef } from 'react'
import type { ItemSlot } from '../../../../shared/poe2/highlight-targets'
import type { PlayingPiece } from '../../../../shared/poe2/windows/playing'
import { isAuthored } from '../game-tip/author-tip'
import { AuthorMark } from '../game-tip/AuthorMark'
import { useTipAnchor } from '../game-tip/use-tip-anchor'
import { useNewPiece } from '../motion/use-new-piece'
import { imageNamed } from '../shell/item-images'
import { SymbolLight } from '../shell/LivingIcon'
import { PieceFigure } from '../shell/PieceFigure'
import type { PlayingPart } from './playing-part'
import '../styles/poe2-gear.css'

const BELT: readonly ItemSlot[] = ['lifeFlask', 'manaFlask', 'charm1', 'charm2', 'charm3']

function Piece({ piece, texts }: PlayingPart & { piece: PlayingPiece }): React.JSX.Element {
  const { t } = texts
  const { slot, name, mark, tip } = piece
  const subject = useMemo(() => tip && ({ kind: 'ready', view: tip } as const), [tip])
  const anchor = useTipAnchor(subject)
  const inBelt = BELT.includes(slot)
  const isUnique = piece.rarity === 'unique' && !inBelt
  const figure = (
    <PieceFigure
      slot={slot}
      image={piece.image === null ? null : imageNamed(piece.image.replaceAll('_', ' '))}
      picture={piece.picture}
      kind={piece.kind}
      empty={name === null}
    />
  )
  return (
    <button
      type="button"
      data-place={slot}
      className={[inBelt ? '' : `slot ${slot}`, piece.rarity ?? 'empty'].join(' ').trim()}
      data-swap={mark === 'swap' ? '' : undefined}
      data-gesture={isUnique ? 'unique' : undefined}
      aria-label={[
        `${piece.place}: ${name ?? t('emptySlot')}`,
        mark === 'swap' && name ? t('playMarkSwap') : null,
        piece.why,
        isAuthored(tip) ? t('authorTip') : null
      ]
        .filter(Boolean)
        .join('. ')}
      {...anchor}
    >
      {inBelt ? <i>{figure}</i> : figure}
      {isUnique ? <SymbolLight /> : null}
      {isAuthored(tip) ? <AuthorMark label={t('authorTip')} /> : null}
    </button>
  )
}

/** The pieces where the game shows them. Only one that asks for something is marked. */
export function PlayingGear(props: PlayingPart): React.JSX.Element {
  const { view, texts } = props
  const pieceOf = (piece: PlayingPiece): React.JSX.Element => (
    <Piece key={piece.slot} {...props} piece={piece} />
  )
  const board = useRef<HTMLElement>(null)
  const worn = useMemo(
    () => new Map(view.pieces.map(({ slot, name }) => [slot, name] as const)),
    [view.pieces]
  )
  useNewPiece(board, worn)
  const inBelt = view.pieces.filter(
    ({ slot, name, tip }) => BELT.includes(slot) && (name !== null || isAuthored(tip))
  )
  return (
    <section ref={board} className="pl-gear gear-board" aria-label={texts.t('playPieces')}>
      <div className="inventory">
        {view.pieces.filter(({ slot }) => !BELT.includes(slot)).map(pieceOf)}
      </div>
      {inBelt.length > 0 ? <div className="flask-belt">{inBelt.map(pieceOf)}</div> : null}
    </section>
  )
}
