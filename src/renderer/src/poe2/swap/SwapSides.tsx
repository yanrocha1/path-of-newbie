import type { SwapAttribute, SwapCard as Card, SwapPiece } from '../../../../shared/poe2/swap'
import type { GameWords } from '../../../../shared/poe2/game-language'
import { itemKind, rarityLook } from '../build/item-look'
import { pieceArt } from '../build/piece-art'
import { useGoalItems } from '../build/goal-items'
import { useGameWords } from '../game-tip/use-game-words'
import { useTipPiece } from '../game-tip/use-tip-anchor'
import { useText, type Poe2Texts, type TextKey } from '../i18n/use-text'
import { Icon } from '../shell/Icon'
import { GemStone } from '../shell/GemStone'
import { gemImage } from '../build/gem-look'
import { ItemIcon } from '../shell/ItemIcon'
import { PieceDrawing } from '../shell/PieceFigure'
import { pieceName, pieceTip, type PieceKind } from './piece-in-game'

type Counted = { readonly piece: SwapPiece; readonly times: number }

export const ATTRIBUTE_TEXT = {
  str: 'swapStr',
  dex: 'swapDex',
  int: 'swapInt',
  spirit: 'swapSpirit'
} as const satisfies Record<SwapAttribute | 'spirit', TextKey>

/** Points need none: they are most of the list, and the tree's drawing says it. */
const KIND_TEXT: Partial<Record<PieceKind, TextKey>> = {
  support: 'planSupport',
  rune: 'planRune',
  anoint: 'planAnoint',
  jewel: 'planJewel',
  attribute: 'planAttribute',
  quality: 'planQuality'
}

/** The rest of a long step stays one click away. */
const MOST_SHOWN = 3

const isPoint = (kind: PieceKind | 'step'): boolean => kind === 'point' || kind === 'attribute'

function PieceImage({ piece, kind }: { piece: SwapPiece; kind: PieceKind }): React.JSX.Element {
  if (kind === 'support' || kind === 'quality') {
    return <GemStone name={piece.name} image={gemImage(piece.name)} support={kind === 'support'} />
  }
  const drawing = piece.base ? itemKind(piece.base) : null
  return (
    <span className="swap-piece-image" data-rarity={piece.rarity && rarityLook(piece.rarity)}>
      {drawing ? (
        <PieceDrawing
          art={pieceArt({
            isUnique: rarityLook(piece.rarity ?? 'NORMAL') === 'unique',
            name: piece.name,
            base: piece.base ?? null
          })}
        >
          <ItemIcon kind={drawing} size={30} />
        </PieceDrawing>
      ) : isPoint(kind) ? (
        <Icon name="tree" size={30} />
      ) : (
        <ItemIcon kind="jewel" size={30} />
      )}
    </span>
  )
}

const keyOf = ({ kind, name, skill, slot, attribute }: SwapPiece): string =>
  [kind, name, skill, slot, attribute].join('|')

/** The same small point many times is one line. */
export function counted(pieces: readonly SwapPiece[]): readonly Counted[] {
  const same = new Map<string, Counted>()
  for (const piece of pieces) {
    const key = keyOf(piece)
    same.set(key, { piece, times: (same.get(key)?.times ?? 0) + 1 })
  }
  return [...same.values()]
}

export function nameOf(
  { piece, times }: Counted,
  kind: PieceKind,
  words: GameWords,
  t: Poe2Texts['t']
): string {
  const name = piece.attribute
    ? t(ATTRIBUTE_TEXT[piece.attribute])
    : piece.quality === undefined
      ? pieceName(piece, piece.kind ?? kind, words)
      : `${pieceName(piece, 'quality', words)} ${piece.quality}%`
  return times > 1 ? t('swapTimes', { name, n: times }) : name
}

function Piece(props: {
  one: Counted
  kind: PieceKind
  slot: SwapPiece['slot'] | null
  hasImage: boolean
}): React.JSX.Element {
  const { t } = useText()
  const words = useGameWords()
  const itemIn = useGoalItems()
  const { piece } = props.one
  const label = piece.kind && KIND_TEXT[piece.kind]
  const facts = [
    piece.base && piece.base !== piece.name ? words.name('bases', piece.base) : null,
    label ? t(label) : null,
    piece.skill ? words.name('gems', piece.skill) : piece.slot ? itemIn(piece.slot).slotName : null
  ].filter((fact) => fact !== null)
  const slot = props.slot ?? piece.slot
  const tip = useTipPiece(pieceTip(piece, props.kind, slot ? itemIn(slot).tip : null))
  return (
    <div className="swap-piece" {...tip}>
      {props.hasImage ? <PieceImage piece={piece} kind={props.kind} /> : null}
      <span>
        <b>{nameOf(props.one, props.kind, words, t)}</b>
        {facts.length > 0 ? <small>{facts.join(' · ')}</small> : null}
      </span>
    </div>
  )
}

function Side(props: { card: Card; side: 'out' | 'in' }): React.JSX.Element {
  const { t } = useText()
  const { card, side } = props
  // The point asked for comes first; the way to it, after.
  const pieces = counted(card.kind === 'point' && side === 'in' ? card.in.toReversed() : card[side])
  const shown = card.kind === 'step' ? pieces.slice(0, MOST_SHOWN) : pieces
  const more = pieces.slice(shown.length)
  const row = (one: Counted, index: number): React.JSX.Element => {
    const kind = one.piece.kind ?? (card.kind === 'step' ? 'point' : card.kind)
    const before = pieces[index - 1]?.piece.kind
    return (
      <Piece
        key={keyOf(one.piece)}
        one={one}
        kind={kind}
        slot={card.slot}
        hasImage={!isPoint(kind) || index === 0 || (before !== undefined && !isPoint(before))}
      />
    )
  }
  return (
    <div className="swap-side" data-side={side}>
      <small>{t(side === 'out' ? 'swapOut' : 'swapIn')}</small>
      {pieces.length === 0 ? <p>{t(side === 'out' ? 'swapNothingOut' : 'swapNothingIn')}</p> : null}
      {shown.map(row)}
      {more.length > 0 ? (
        <details>
          <summary>{t('planMore', { n: more.reduce((sum, { times }) => sum + times, 0) })}</summary>
          {more.map((one, index) => row(one, shown.length + index))}
        </details>
      ) : null}
    </div>
  )
}

/** The item's lines the engine is given, so a line lost on the way is seen before accepting. The
 *  engine does not say which of them it knows. */
function Lines({
  piece,
  kind,
  named
}: {
  piece: SwapPiece
  kind: PieceKind
  named: boolean
}): React.JSX.Element | null {
  const { t } = useText()
  const words = useGameWords()
  const { lines, recipe } = piece
  if (!lines) {
    return null
  }
  return (
    <div className="swap-lines">
      <small>
        {named
          ? `${pieceName(piece, piece.kind ?? kind, words)}:`
          : t(lines.length > 0 ? 'swapLines' : 'swapNoLines')}
      </small>
      {lines.length > 0 ? (
        <ul>
          {counted(words.lines(lines).map((name) => ({ name }))).map(
            ({ piece: { name }, times }) => (
              <li key={name}>{times > 1 ? t('swapTimes', { name, n: times }) : name}</li>
            )
          )}
        </ul>
      ) : null}
      {recipe && recipe.length > 0 ? (
        <small>
          {t('planRecipe', { list: recipe.map((name) => words.name('bases', name)).join(', ') })}
        </small>
      ) : null}
    </div>
  )
}

/** The pieces whose effect the card says: of points, those that enter, or that leave for nothing. */
function explained({ kind, out, in: into }: Card): readonly SwapPiece[] {
  return kind === 'item' || kind === 'support'
    ? into.slice(0, 1)
    : counted(kind === 'point' && into.length === 0 ? out : into).map(({ piece }) => piece)
}

/** What leaves and what enters, of one kind or of several. */
export function SwapSides({ card }: { card: Card }): React.JSX.Element {
  return (
    <>
      <div className="swap-sides">
        <Side card={card} side="out" />
        <Icon name="arrow" />
        <Side card={card} side="in" />
      </div>
      {explained(card).map((piece) => (
        <Lines
          key={keyOf(piece)}
          piece={piece}
          kind={card.kind === 'point' ? 'point' : 'item'}
          named={card.kind !== 'item'}
        />
      ))}
    </>
  )
}
